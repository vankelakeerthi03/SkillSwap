"""API views for peer Connection workflows with transactions and duplicate prevention."""

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction
from django.db.models import Q
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from notifications.services import create_notification

from .models import Connection, UserBlock
from messaging.models import Conversation
from .serializers import ConnectionCreateSerializer, ConnectionSerializer, ConnectionPeerSerializer


class ConnectionListCreateView(generics.ListCreateAPIView):
    """
    GET: Accepted connections for the authenticated user.
    POST: Send a new connection request safely (no self-request, no duplicates).
    """

    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ConnectionSerializer

    def get_queryset(self):
        user = self.request.user
        blocked_ids = set(UserBlock.objects.filter(blocker=user).values_list("blocked_id", flat=True))
        blocked_ids.update(UserBlock.objects.filter(blocked=user).values_list("blocker_id", flat=True))
        return (
            Connection.objects.select_related(
                "requester", "requester__profile", "receiver", "receiver__profile"
            )
            .filter(
                Q(requester=user) | Q(receiver=user),
                status=Connection.Status.ACCEPTED,
            )
            .exclude(
                (Q(requester__is_hidden_by_admin=True) & ~Q(requester=user))
                | (Q(receiver__is_hidden_by_admin=True) & ~Q(receiver=user))
            )
            .exclude(
                Q(requester=user, receiver_id__in=blocked_ids)
                | Q(receiver=user, requester_id__in=blocked_ids)
            )
            .order_by("-updated_at")
        )

    def create(self, request, *args, **kwargs):
        serializer = ConnectionCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        receiver_id = serializer.validated_data["receiver_id"]
        message = serializer.validated_data.get("message", "").strip()

        if request.user.is_hidden_by_admin:
            return Response(
                {"detail": "This account cannot send new connection requests."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if str(receiver_id) == str(request.user.id):
            return Response(
                {"detail": "You cannot send a connection request to yourself."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        receiver = User.objects.filter(
            id=receiver_id,
            is_active=True,
            is_suspended=False,
            is_hidden_by_admin=False,
        ).first()
        if not receiver:
            return Response(
                {"detail": "Member not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if UserBlock.objects.filter(
            Q(blocker=request.user, blocked=receiver)
            | Q(blocker=receiver, blocked=request.user)
        ).exists():
            return Response(
                {"detail": "Connection requests are unavailable for this member."},
                status=status.HTTP_403_FORBIDDEN,
            )

        with transaction.atomic():
            existing = (
                Connection.objects.select_for_update()
                .filter(
                    Q(requester=request.user, receiver=receiver)
                    | Q(requester=receiver, receiver=request.user),
                    status__in=[Connection.Status.PENDING, Connection.Status.ACCEPTED],
                )
                .first()
            )
            if existing:
                if existing.status == Connection.Status.ACCEPTED:
                    msg = "You are already connected with this member."
                elif existing.requester_id == request.user.id:
                    msg = "You already have a pending connection request with this member."
                else:
                    msg = "This member has already sent you a connection request. Check Incoming requests."
                return Response({"detail": msg}, status=status.HTTP_409_CONFLICT)

            conn = Connection.objects.create(
                requester=request.user,
                receiver=receiver,
                status=Connection.Status.PENDING,
                message=message,
            )

        conn = Connection.objects.select_related(
            "requester", "requester__profile", "receiver", "receiver__profile"
        ).get(pk=conn.pk)

        create_notification(
            recipient=conn.receiver,
            actor=request.user,
            event_type="connection_request",
            title="New Connection Request",
            message=f"{request.user.full_name} sent you a connection request.",
            link="/connections",
        )

        return Response(
            ConnectionSerializer(conn, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class IncomingConnectionsView(generics.ListAPIView):
    """Pending incoming connection requests."""

    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ConnectionSerializer

    def get_queryset(self):
        return (
            Connection.objects.select_related(
                "requester", "requester__profile", "receiver", "receiver__profile"
            )
            .filter(receiver=self.request.user, status=Connection.Status.PENDING)
            .exclude(requester__is_hidden_by_admin=True)
            .exclude(requester_id__in=UserBlock.objects.filter(
                Q(blocker=self.request.user) | Q(blocked=self.request.user)
            ).values_list("blocked_id", flat=True))
            .exclude(requester_id__in=UserBlock.objects.filter(
                blocked=self.request.user
            ).values_list("blocker_id", flat=True))
            .order_by("-created_at")
        )


class OutgoingConnectionsView(generics.ListAPIView):
    """Pending outgoing connection requests."""

    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ConnectionSerializer

    def get_queryset(self):
        return (
            Connection.objects.select_related(
                "requester", "requester__profile", "receiver", "receiver__profile"
            )
            .filter(requester=self.request.user, status=Connection.Status.PENDING)
            .exclude(receiver__is_hidden_by_admin=True)
            .exclude(receiver_id__in=UserBlock.objects.filter(
                Q(blocker=self.request.user) | Q(blocked=self.request.user)
            ).values_list("blocked_id", flat=True))
            .exclude(receiver_id__in=UserBlock.objects.filter(
                blocked=self.request.user
            ).values_list("blocker_id", flat=True))
            .order_by("-created_at")
        )


class _ConnectionActionView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    actor_field = None  # "receiver" or "requester"
    target_status = None

    def post(self, request, pk):
        with transaction.atomic():
            conn = Connection.objects.select_for_update().filter(pk=pk).first()
            if not conn:
                return Response({"detail": "Connection request not found."}, status=status.HTTP_404_NOT_FOUND)

            actor_id = getattr(conn, f"{self.actor_field}_id")
            if actor_id != request.user.id:
                return Response(
                    {"detail": "You are not authorized to perform this action."},
                    status=status.HTTP_403_FORBIDDEN,
                )

            if conn.status != Connection.Status.PENDING:
                return Response(
                    {"detail": f"Cannot update a request that is already {conn.status.lower()}."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if self.target_status == Connection.Status.ACCEPTED:
                if UserBlock.objects.filter(
                    Q(blocker_id=conn.requester_id, blocked_id=conn.receiver_id)
                    | Q(blocker_id=conn.receiver_id, blocked_id=conn.requester_id)
                ).exists():
                    return Response(
                        {"detail": "This connection cannot be accepted."},
                        status=status.HTTP_403_FORBIDDEN,
                    )

            conn.status = self.target_status
            conn.save(update_fields=["status", "updated_at"])

        conn = Connection.objects.select_related(
            "requester", "requester__profile", "receiver", "receiver__profile"
        ).get(pk=conn.pk)

        recipient = conn.requester
        event_type = {
            Connection.Status.ACCEPTED: "connection_accepted",
            Connection.Status.REJECTED: "connection_rejected",
            Connection.Status.CANCELLED: "connection_cancelled",
        }.get(conn.status)

        if event_type:
            create_notification(
                recipient=recipient,
                actor=request.user,
                event_type=event_type,
                title=f"Connection {conn.status.title()}",
                message=f"{request.user.full_name} {conn.status.lower()} your connection request.",
                link="/connections",
            )

        return Response(ConnectionSerializer(conn, context={"request": request}).data)


class AcceptConnectionView(_ConnectionActionView):
    actor_field = "receiver"
    target_status = Connection.Status.ACCEPTED


class RejectConnectionView(_ConnectionActionView):
    actor_field = "receiver"
    target_status = Connection.Status.REJECTED


class CancelConnectionView(_ConnectionActionView):
    actor_field = "requester"
    target_status = Connection.Status.CANCELLED


class RemoveConnectionView(APIView):
    """Remove an accepted connection. Its conversation and messages cascade-delete."""

    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, pk):
        conn = Connection.objects.filter(
            pk=pk, status=Connection.Status.ACCEPTED
        ).filter(
            Q(requester=request.user) | Q(receiver=request.user)
        ).first()

        if not conn:
            return Response(
                {"detail": "Accepted connection not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        conn.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class BlockedUsersView(APIView):
    """List blocked users and create a block."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        blocks = UserBlock.objects.filter(
            blocker=request.user
        ).select_related("blocked", "blocked__profile")

        results = []
        for block in blocks:
            results.append({
                "user": ConnectionPeerSerializer(
                    block.blocked, context={"request": request}
                ).data,
                "created_at": block.created_at,
            })
        return Response(results)

    def post(self, request):
        blocked_id = request.data.get("blocked_user_id")
        if not blocked_id:
            return Response(
                {"detail": "blocked_user_id is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if str(blocked_id) == str(request.user.id):
            return Response(
                {"detail": "You cannot block yourself."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        blocked_user = User.objects.filter(
            id=blocked_id, is_active=True
        ).first()

        if not blocked_user:
            return Response(
                {"detail": "Member not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        block, created = UserBlock.objects.get_or_create(
            blocker=request.user,
            blocked=blocked_user,
        )

        if created:
            conversation = Conversation.objects.filter(
                connection__status=Connection.Status.ACCEPTED,
            ).filter(
                Q(
                    connection__requester=request.user,
                    connection__receiver=blocked_user,
                )
                | Q(
                    connection__requester=blocked_user,
                    connection__receiver=request.user,
                )
            ).first()

            channel_layer = get_channel_layer()
            if conversation and channel_layer:
                async_to_sync(channel_layer.group_send)(
                    f"chat_{conversation.id.hex}",
                    {"type": "chat.blocked"},
                )

        return Response(
            {
                "detail": "User blocked." if created else "User is already blocked.",
                "blocked_user": ConnectionPeerSerializer(
                    blocked_user, context={"request": request}
                ).data,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class UnblockUserView(APIView):
    """Remove a block created by the authenticated user."""

    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, user_id):
        deleted, _ = UserBlock.objects.filter(
            blocker=request.user, blocked_id=user_id
        ).delete()

        if not deleted:
            return Response(
                {"detail": "Blocked user not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response(status=status.HTTP_204_NO_CONTENT)

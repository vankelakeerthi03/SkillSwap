"""API views for peer Connection workflows with transactions and duplicate prevention."""

from django.db import transaction
from django.db.models import Q
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from notifications.services import create_notification

from .models import Connection
from .serializers import ConnectionCreateSerializer, ConnectionSerializer


class ConnectionListCreateView(generics.ListCreateAPIView):
    """
    GET: Accepted connections for the authenticated user.
    POST: Send a new connection request safely (no self-request, no duplicates).
    """

    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ConnectionSerializer

    def get_queryset(self):
        user = self.request.user
        return (
            Connection.objects.select_related(
                "requester", "requester__profile", "receiver", "receiver__profile"
            )
            .filter(
                Q(requester=user) | Q(receiver=user),
                status=Connection.Status.ACCEPTED,
            )
            .order_by("-updated_at")
        )

    def create(self, request, *args, **kwargs):
        serializer = ConnectionCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        receiver_id = serializer.validated_data["receiver_id"]
        message = serializer.validated_data.get("message", "").strip()

        if str(receiver_id) == str(request.user.id):
            return Response(
                {"detail": "You cannot send a connection request to yourself."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        receiver = User.objects.filter(
            id=receiver_id,
            is_active=True,
            is_suspended=False,
        ).first()
        if not receiver:
            return Response(
                {"detail": "Member not found."},
                status=status.HTTP_404_NOT_FOUND,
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

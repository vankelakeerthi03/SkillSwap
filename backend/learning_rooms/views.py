import os

from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import LearningRoom, RoomMember, RoomMessage
from .serializers import (
    LearningRoomSerializer,
    RoomMemberSerializer,
    RoomMessageSerializer,
)


class LearningRoomListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = LearningRoom.objects.filter(
            is_active=True
        ).select_related("host").annotate(
            active_member_count=Count(
                "members",
                filter=Q(members__status=RoomMember.Status.ACTIVE),
            )
        ).order_by("-created_at")

        if request.query_params.get("mine") == "true":
            queryset = queryset.filter(
                Q(host=request.user)
                | Q(
                    members__user=request.user,
                    members__status=RoomMember.Status.ACTIVE,
                )
            ).distinct()
        else:
            queryset = queryset.filter(
                Q(visibility=LearningRoom.Visibility.PUBLIC)
                | Q(host=request.user)
                | Q(
                    members__user=request.user,
                    members__status=RoomMember.Status.ACTIVE,
                )
            ).distinct()

        topic = request.query_params.get("topic")
        if topic:
            queryset = queryset.filter(topic__icontains=topic)

        return Response(
            LearningRoomSerializer(
                queryset, many=True, context={"request": request}
            ).data
        )

    def post(self, request):
        serializer = LearningRoomSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        room = serializer.save(host=request.user)

        RoomMember.objects.create(
            room=room,
            user=request.user,
        )

        return Response(
            LearningRoomSerializer(
                room, context={"request": request}
            ).data,
            status=status.HTTP_201_CREATED,
        )


class LearningRoomJoinLeaveView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk, action):
        with transaction.atomic():
            room = get_object_or_404(
                LearningRoom.objects.select_for_update(),
                pk=pk,
                is_active=True,
            )

            membership = RoomMember.objects.filter(
                room=room,
                user=request.user,
            ).first()

            if action == "join":
                if room.visibility == LearningRoom.Visibility.PRIVATE:
                    if room.host_id != request.user.id:
                        return Response(
                            {"detail": "This is a private room."},
                            status=status.HTTP_403_FORBIDDEN,
                        )

                if membership and membership.status == RoomMember.Status.ACTIVE:
                    return Response(
                        {"detail": "You are already a member."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                active_count = RoomMember.objects.filter(
                    room=room,
                    status=RoomMember.Status.ACTIVE,
                ).count()

                if active_count >= room.max_members:
                    return Response(
                        {"detail": "This room is full."},
                        status=status.HTTP_409_CONFLICT,
                    )

                if membership:
                    membership.status = RoomMember.Status.ACTIVE
                    membership.left_at = None
                    membership.joined_at = timezone.now()
                    membership.save(
                        update_fields=["status", "left_at", "joined_at"]
                    )
                else:
                    RoomMember.objects.create(room=room, user=request.user)

                message = "Successfully joined the room."

            elif action == "leave":
                if room.host_id == request.user.id:
                    return Response(
                        {"detail": "The host cannot leave their room. Deactivate it instead."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                if not membership or membership.status != RoomMember.Status.ACTIVE:
                    return Response(
                        {"detail": "You are not an active member."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                membership.status = RoomMember.Status.LEFT
                membership.left_at = timezone.now()
                membership.save(update_fields=["status", "left_at"])
                message = "You left the room."

            else:
                return Response(
                    {"detail": "Invalid action."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        return Response({"detail": message})


class LearningRoomMembersView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        room = get_object_or_404(
            LearningRoom.objects.filter(is_active=True),
            pk=pk,
        )

        if room.visibility == LearningRoom.Visibility.PRIVATE:
            is_allowed = room.host_id == request.user.id or RoomMember.objects.filter(
                room=room,
                user=request.user,
                status=RoomMember.Status.ACTIVE,
            ).exists()

            if not is_allowed:
                return Response(
                    {"detail": "You do not have access to this room."},
                    status=status.HTTP_403_FORBIDDEN,
                )

        members = RoomMember.objects.filter(
            room=room,
            status=RoomMember.Status.ACTIVE,
        ).select_related("user").order_by("joined_at")

        return Response(RoomMemberSerializer(members, many=True).data)


class LearningRoomMessagesView(APIView):
    permission_classes = [IsAuthenticated]

    def get_room_membership(self, request, pk):
        room = get_object_or_404(
            LearningRoom.objects.filter(is_active=True),
            pk=pk,
        )
        membership = RoomMember.objects.filter(
            room=room,
            user=request.user,
            status=RoomMember.Status.ACTIVE,
        ).first()

        if not membership:
            return None, None

        return room, membership

    def get(self, request, pk):
        room, membership = self.get_room_membership(request, pk)

        if not membership:
            return Response(
                {"detail": "Join this room to view messages."},
                status=status.HTTP_403_FORBIDDEN,
            )

        messages = RoomMessage.objects.filter(
            room=room
        ).select_related("sender").order_by("-created_at")[:100]

        return Response(
            RoomMessageSerializer(
                reversed(messages), many=True
            ).data
        )

    def post(self, request, pk):
        room, membership = self.get_room_membership(request, pk)

        if not membership:
            return Response(
                {"detail": "Join this room to send messages."},
                status=status.HTTP_403_FORBIDDEN,
            )

        content = str(request.data.get("content", "")).strip()

        if not content or len(content) > 3000:
            return Response(
                {"detail": "Message must contain 1 to 3000 characters."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        message = RoomMessage.objects.create(
            room=room,
            sender=request.user,
            content=content,
        )

        return Response(
            RoomMessageSerializer(message).data,
            status=status.HTTP_201_CREATED,
        )


class LearningRoomVideoTokenView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        room = get_object_or_404(
            LearningRoom.objects.filter(is_active=True),
            pk=pk,
        )

        is_member = RoomMember.objects.filter(
            room=room,
            user=request.user,
            status=RoomMember.Status.ACTIVE,
        ).exists()

        if not is_member:
            return Response(
                {"detail": "Join this room before starting a video call."},
                status=status.HTTP_403_FORBIDDEN,
            )

        livekit_url = os.environ.get("LIVEKIT_URL")
        api_key = os.environ.get("LIVEKIT_API_KEY")
        api_secret = os.environ.get("LIVEKIT_API_SECRET")

        if not all([livekit_url, api_key, api_secret]):
            return Response(
                {"detail": "Group calling is not configured on the server."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        try:
            from livekit import api

            room_name = f"skillswap-room-{room.pk}"
            display_name = (
                getattr(request.user, "full_name", None)
                or "SkillSwap Member"
            )[:64]

            token = (
                api.AccessToken(api_key, api_secret)
                .with_identity(str(request.user.pk))
                .with_name(display_name)
                .with_grants(
                    api.VideoGrants(
                        room_join=True,
                        room=room_name,
                        can_publish=True,
                        can_subscribe=True,
                        can_publish_data=True,
                    )
                )
                .to_jwt()
            )

            return Response({
                "token": token,
                "server_url": livekit_url,
                "room_name": room_name,
            })
        except Exception:
            return Response(
                {"detail": "Could not create a group call token."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

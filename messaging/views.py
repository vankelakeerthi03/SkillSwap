from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from connections.models import Connection
from .models import Conversation, Message


def get_peer(connection, user):
    return (
        connection.receiver
        if connection.requester_id == user.id
        else connection.requester
    )


def message_data(message):
    return {
        "id": str(message.id),
        "sender_id": str(message.sender_id),
        "sender_name": message.sender.full_name,
        "content": message.content,
        "created_at": message.created_at.isoformat(),
        "read_at": message.read_at.isoformat() if message.read_at else None,
    }


class ConversationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        connections = Connection.objects.filter(
            Q(requester=request.user) | Q(receiver=request.user),
            status=Connection.Status.ACCEPTED,
        ).select_related(
            "requester", "receiver",
            "requester__profile", "receiver__profile",
        )

        results = []
        for connection in connections:
            conversation, _ = Conversation.objects.get_or_create(
                connection=connection
            )
            peer = get_peer(connection, request.user)
            last_message = conversation.messages.select_related(
                "sender"
            ).order_by("-created_at").first()

            picture_url = None
            if peer.profile_picture:
                picture_url = request.build_absolute_uri(
                    peer.profile_picture.url
                )

            results.append({
                "id": str(conversation.id),
                "connection_id": str(connection.id),
                "peer": {
                    "id": str(peer.id),
                    "full_name": peer.full_name,
                    "profile_picture_url": picture_url,
                },
                "last_message": (
                    message_data(last_message) if last_message else None
                ),
                "unread_count": conversation.messages.filter(
                    read_at__isnull=True
                ).exclude(sender=request.user).count(),
                "updated_at": conversation.updated_at.isoformat(),
            })

        results.sort(key=lambda item: item["updated_at"], reverse=True)
        return Response(results)


class ConversationMessagesView(APIView):
    permission_classes = [IsAuthenticated]

    def get_conversation(self, request, conversation_id):
        conversation = get_object_or_404(
            Conversation.objects.select_related("connection"),
            pk=conversation_id,
        )
        connection = conversation.connection

        if (
            connection.status != Connection.Status.ACCEPTED
            or request.user.id not in (
                connection.requester_id,
                connection.receiver_id,
            )
        ):
            return None

        return conversation

    def get(self, request, conversation_id):
        conversation = self.get_conversation(request, conversation_id)
        if not conversation:
            return Response(
                {"detail": "You do not have access to this conversation."},
                status=status.HTTP_403_FORBIDDEN,
            )

        unread = conversation.messages.filter(
            read_at__isnull=True
        ).exclude(sender=request.user)
        unread_ids = list(unread.values_list("id", flat=True))
        if unread_ids:
            from django.utils import timezone
            read_time = timezone.now()
            unread.update(read_at=read_time)
            channel_layer = get_channel_layer()
            if channel_layer:
                async_to_sync(channel_layer.group_send)(
                    f"chat_{conversation.id.hex}",
                    {
                        "type": "chat.read_receipt",
                        "message_ids": [str(item) for item in unread_ids],
                        "reader_id": str(request.user.id),
                        "read_at": read_time.isoformat(),
                    },
                )

        messages = conversation.messages.select_related("sender").order_by(
            "created_at"
        )[:100]

        return Response([message_data(item) for item in messages])

    def post(self, request, conversation_id):
        conversation = self.get_conversation(request, conversation_id)
        if not conversation:
            return Response(
                {"detail": "You do not have access to this conversation."},
                status=status.HTTP_403_FORBIDDEN,
            )

        content = request.data.get("content", "")
        if not isinstance(content, str) or not content.strip():
            return Response(
                {"detail": "Message cannot be empty."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if len(content) > 5000:
            return Response(
                {"detail": "Message cannot exceed 5000 characters."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        message = Message.objects.create(
            conversation=conversation,
            sender=request.user,
            content=content.strip(),
        )
        conversation.save(update_fields=["updated_at"])

        return Response(
            message_data(message),
            status=status.HTTP_201_CREATED,
        )

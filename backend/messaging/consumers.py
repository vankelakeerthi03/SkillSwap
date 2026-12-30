import json

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.utils import timezone
from django.db.models import Q

from connections.models import Connection, UserBlock
from notifications.services import create_notification
from .models import Conversation, Message


@database_sync_to_async
def get_chat_access(conversation_id, user_id):
    conversation = (
        Conversation.objects.select_related("connection")
        .filter(pk=conversation_id)
        .first()
    )
    if not conversation:
        return None

    connection = conversation.connection
    if connection.status != Connection.Status.ACCEPTED:
        return None

    if UserBlock.objects.filter(
        Q(blocker_id=connection.requester_id, blocked_id=connection.receiver_id)
        | Q(blocker_id=connection.receiver_id, blocked_id=connection.requester_id)
    ).exists():
        return None

    if user_id not in (connection.requester_id, connection.receiver_id):
        return None

    return True


@database_sync_to_async
def save_chat_message(conversation_id, user):
    return None


@database_sync_to_async
def create_chat_message(conversation_id, user, content):
    conversation = Conversation.objects.select_related(
        "connection", "connection__requester", "connection__receiver"
    ).filter(pk=conversation_id).first()

    if not conversation:
        return None

    connection = conversation.connection
    if (
        connection.status != Connection.Status.ACCEPTED
        or user.id not in (connection.requester_id, connection.receiver_id)
        or UserBlock.objects.filter(
            Q(blocker_id=connection.requester_id, blocked_id=connection.receiver_id)
            | Q(blocker_id=connection.receiver_id, blocked_id=connection.requester_id)
        ).exists()
    ):
        return None

    message = Message.objects.create(
        conversation=conversation,
        sender=user,
        content=content,
    )
    conversation.updated_at = timezone.now()
    conversation.save(update_fields=["updated_at"])

    recipient = (
        connection.receiver
        if user.id == connection.requester_id
        else connection.requester
    )

    create_notification(
        recipient=recipient,
        actor=user,
        event_type="new_message",
        title="New Chat Message",
        message=f"{user.full_name}: {content[:120]}",
        link="/chat",
    )

    return {
        "id": str(message.id),
        "sender_id": str(user.id),
        "sender_name": user.full_name,
        "content": message.content,
        "created_at": message.created_at.isoformat(),
        "read_at": None,
    }


@database_sync_to_async
def mark_chat_messages_read(conversation_id, user):
    conversation = Conversation.objects.select_related("connection").filter(
        pk=conversation_id
    ).first()
    if not conversation:
        return None

    connection = conversation.connection
    if (
        connection.status != Connection.Status.ACCEPTED
        or user.id not in (connection.requester_id, connection.receiver_id)
        or UserBlock.objects.filter(
            Q(blocker_id=connection.requester_id, blocked_id=connection.receiver_id)
            | Q(blocker_id=connection.receiver_id, blocked_id=connection.requester_id)
        ).exists()
    ):
        return None

    unread = conversation.messages.filter(read_at__isnull=True).exclude(sender=user)
    message_ids = [str(item) for item in unread.values_list("id", flat=True)]
    if not message_ids:
        return None
    read_time = timezone.now()
    unread.update(read_at=read_time)
    return {
        "message_ids": message_ids,
        "reader_id": str(user.id),
        "read_at": read_time.isoformat(),
    }


class ChatConsumer(AsyncWebsocketConsumer):
    async def send_json(self, content):
        await self.send(text_data=json.dumps(content))

    async def connect(self):
        self.user = self.scope.get("user")
        self.conversation_id = self.scope["url_route"]["kwargs"][
            "conversation_id"
        ]

        if not self.user or not self.user.is_authenticated:
            await self.close(code=4401)
            return

        allowed = await get_chat_access(
            self.conversation_id,
            self.user.id,
        )
        if not allowed:
            await self.close(code=4403)
            return

        self.room_group_name = f"chat_{self.conversation_id.hex}"

        await self.channel_layer.group_add(
            self.room_group_name,
            self.channel_name,
        )
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, "room_group_name"):
            await self.channel_layer.group_discard(
                self.room_group_name,
                self.channel_name,
            )

    async def receive(self, text_data=None, bytes_data=None):
        allowed = await get_chat_access(self.conversation_id, self.user.id)
        if not allowed:
            await self.close(code=4403)
            return

        try:
            payload = json.loads(text_data or "{}")
        except (TypeError, ValueError):
            await self.send_json({
                "type": "error",
                "detail": "Invalid message format.",
            })
            return

        if payload.get("type") == "typing":
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    "type": "chat.typing",
                    "sender_id": str(self.user.id),
                    "sender_name": self.user.full_name,
                    "is_typing": bool(payload.get("is_typing")),
                },
            )
            return

        if payload.get("type") == "read":
            receipt = await mark_chat_messages_read(self.conversation_id, self.user)
            if receipt:
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {"type": "chat.read_receipt", **receipt},
                )
            return

        call_event_types = {
            "call_offer",
            "call_answer",
            "ice_candidate",
            "call_reject",
            "call_end",
        }

        if payload.get("type") in call_event_types:
            data = payload.get("data", {})
            if not isinstance(data, dict):
                await self.send_json({
                    "type": "error",
                    "detail": "Invalid call signaling data.",
                })
                return

            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    "type": "chat.call_signal",
                    "event_type": payload["type"],
                    "data": data,
                    "sender_id": str(self.user.id),
                },
            )
            return

        content = payload.get("content", "")
        if not isinstance(content, str) or not content.strip():
            await self.send_json({
                "type": "error",
                "detail": "Message cannot be empty.",
            })
            return

        content = content.strip()
        if len(content) > 5000:
            await self.send_json({
                "type": "error",
                "detail": "Message cannot exceed 5000 characters.",
            })
            return

        message = await create_chat_message(
            self.conversation_id,
            self.user,
            content,
        )
        if not message:
            await self.close(code=4403)
            return

        await self.channel_layer.group_send(
            self.room_group_name,
            {
                "type": "chat.message",
                "message": message,
            },
        )

    async def chat_typing(self, event):
        if event["sender_id"] == str(self.user.id):
            return
        await self.send_json({
            "type": "typing",
            "sender_id": event["sender_id"],
            "sender_name": event["sender_name"],
            "is_typing": event["is_typing"],
        })

    async def chat_message_deleted(self, event):
        await self.send_json({
            "type": "message_deleted",
            "message_id": event["message_id"],
            "deleted_by": event.get("deleted_by"),
        })

    async def chat_message(self, event):
        await self.send_json({
            "type": "message",
            "message": event["message"],
        })


    async def chat_read_receipt(self, event):
        await self.send_json({
            "type": "read_receipt",
            "message_ids": event["message_ids"],
            "reader_id": event["reader_id"],
            "read_at": event["read_at"],
        })

    async def chat_call_signal(self, event):
        if event["sender_id"] == str(self.user.id):
            return

        await self.send_json({
            "type": "call_signal",
            "event_type": event["event_type"],
            "data": event["data"],
            "sender_id": event["sender_id"],
        })



    async def chat_blocked(self, event):
        await self.send_json({"type": "chat_blocked"})
        await self.close(code=4403)

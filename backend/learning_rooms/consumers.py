import json

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.utils import timezone
from notifications.services import create_notification

from .models import LearningRoom, RoomMember, RoomMessage


@database_sync_to_async
def get_learning_room_access(room_id, user_id):
    return LearningRoom.objects.filter(
        id=room_id,
        is_active=True,
        members__user_id=user_id,
        members__status=RoomMember.Status.ACTIVE,
    ).exists()


@database_sync_to_async
def create_room_message(room_id, user, content):
    room = LearningRoom.objects.filter(
        id=room_id,
        is_active=True,
        members__user=user,
        members__status=RoomMember.Status.ACTIVE,
    ).select_related("host").first()

    if not room:
        return None

    message = RoomMessage.objects.create(
        room=room,
        sender=user,
        content=content,
    )

    active_members = RoomMember.objects.filter(
        room=room,
        status=RoomMember.Status.ACTIVE,
    ).exclude(user=user).select_related("user")

    for membership in active_members:
        create_notification(
            recipient=membership.user,
            actor=user,
            event_type="learning_room_message",
            title=f"New Message in {room.name}",
            message=f"{user.full_name}: {content[:120]}",
            link="/learning-rooms",
        )

    return {
        "id": str(message.id),
        "room_id": str(room.id),
        "sender_id": str(user.id),
        "sender_name": user.full_name,
        "content": message.content,
        "created_at": message.created_at.isoformat(),
    }


class LearningRoomConsumer(AsyncWebsocketConsumer):
    async def send_json(self, content):
        await self.send(text_data=json.dumps(content))

    async def connect(self):
        self.user = self.scope.get("user")
        self.room_id = self.scope["url_route"]["kwargs"]["room_id"]

        if not self.user or not self.user.is_authenticated:
            await self.close(code=4401)
            return

        allowed = await get_learning_room_access(
            self.room_id,
            self.user.id,
        )

        if not allowed:
            await self.close(code=4403)
            return

        self.room_group_name = f"learning_room_{self.room_id.hex}"

        await self.channel_layer.group_add(
            self.room_group_name,
            self.channel_name,
        )
        await self.accept()

        await self.send_json({
            "type": "connected",
            "room_id": str(self.room_id),
        })

    async def disconnect(self, close_code):
        if hasattr(self, "room_group_name"):
            await self.channel_layer.group_discard(
                self.room_group_name,
                self.channel_name,
            )

    async def receive(self, text_data=None, bytes_data=None):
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
                    "type": "room.typing",
                    "sender_id": str(self.user.id),
                    "sender_name": self.user.full_name,
                    "is_typing": bool(payload.get("is_typing")),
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

        if len(content) > 3000:
            await self.send_json({
                "type": "error",
                "detail": "Message cannot exceed 3000 characters.",
            })
            return

        message = await create_room_message(
            self.room_id,
            self.user,
            content,
        )

        if not message:
            await self.close(code=4403)
            return

        await self.channel_layer.group_send(
            self.room_group_name,
            {
                "type": "room.message",
                "message": message,
            },
        )

    async def room_typing(self, event):
        if event["sender_id"] == str(self.user.id):
            return
        await self.send_json({
            "type": "typing",
            "sender_id": event["sender_id"],
            "sender_name": event["sender_name"],
            "is_typing": event["is_typing"],
        })

    async def room_message(self, event):
        await self.send_json({
            "type": "message",
            "message": event["message"],
        })

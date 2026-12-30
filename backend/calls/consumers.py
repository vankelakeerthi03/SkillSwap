import uuid

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.db.models import Q

from connections.models import Connection, UserBlock


@database_sync_to_async
def can_call_user(user_id, peer_id):
    if not peer_id or str(user_id) == str(peer_id):
        return False

    connection = Connection.objects.filter(
        Q(requester_id=user_id, receiver_id=peer_id)
        | Q(requester_id=peer_id, receiver_id=user_id),
        status=Connection.Status.ACCEPTED,
    ).first()

    if not connection:
        return False

    return not UserBlock.objects.filter(
        Q(blocker_id=user_id, blocked_id=peer_id)
        | Q(blocker_id=peer_id, blocked_id=user_id)
    ).exists()


class GlobalCallConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        self.user = self.scope.get("user")
        self.user_group = None
        self.active_calls = {}

        if not self.user or not self.user.is_authenticated:
            await self.close(code=4401)
            return

        self.user_group = f"calls_user_{self.user.pk}"
        await self.channel_layer.group_add(
            self.user_group,
            self.channel_name,
        )
        await self.accept()

        await self.send_json({"type": "call_socket_ready"})

    async def disconnect(self, close_code):
        if self.user_group:
            await self.channel_layer.group_discard(
                self.user_group,
                self.channel_name,
            )

        for call_id in list(self.active_calls):
            await self.channel_layer.group_send(
                f"call_{call_id}",
                {
                    "type": "deliver_call_signal",
                    "call_id": call_id,
                    "event_type": "call_end",
                    "sender_id": str(self.user.pk),
                    "data": {"reason": "connection_lost"},
                },
            )
            await self.channel_layer.group_discard(
                f"call_{call_id}",
                self.channel_name,
            )

        self.active_calls.clear()

    async def receive_json(self, content, **kwargs):
        event_type = content.get("type")

        if event_type == "call_offer":
            await self.handle_offer(content)
            return

        if event_type in {
            "call_answer",
            "ice_candidate",
            "call_reject",
            "call_end",
        }:
            await self.handle_call_event(content)
            return

        await self.send_json({
            "type": "error",
            "detail": "Unsupported call event.",
        })

    async def handle_offer(self, content):
        if self.active_calls:
            await self.send_json({
                "type": "error",
                "detail": "You already have an active call.",
            })
            return

        peer_id = content.get("recipient_id")
        call_type = content.get("call_type", "audio")
        description = content.get("description")

        if call_type not in ("audio", "video") or not isinstance(description, dict):
            await self.send_json({
                "type": "error",
                "detail": "Invalid call offer.",
            })
            return

        if not await can_call_user(self.user.pk, peer_id):
            await self.send_json({
                "type": "error",
                "detail": "Calls are allowed only between accepted connections.",
            })
            return

        call_id = str(uuid.uuid4())
        call_group = f"call_{call_id}"

        self.active_calls[call_id] = str(peer_id)

        await self.channel_layer.group_add(
            call_group,
            self.channel_name,
        )

        await self.channel_layer.group_send(
            f"calls_user_{peer_id}",
            {
                "type": "deliver_incoming_call",
                "call_id": call_id,
                "caller_id": str(self.user.pk),
                "caller_name": self.user.full_name,
                "call_type": call_type,
                "description": description,
            },
        )

        await self.send_json({
            "type": "call_started",
            "call_id": call_id,
            "recipient_id": str(peer_id),
        })

    async def deliver_incoming_call(self, event):
        call_id = event["call_id"]

        if self.active_calls:
            await self.channel_layer.group_send(
                f"call_{call_id}",
                {
                    "type": "deliver_call_signal",
                    "call_id": call_id,
                    "event_type": "call_reject",
                    "sender_id": str(self.user.pk),
                    "data": {"reason": "busy"},
                },
            )
            return

        self.active_calls[call_id] = event["caller_id"]

        await self.channel_layer.group_add(
            f"call_{call_id}",
            self.channel_name,
        )

        await self.send_json({
            "type": "incoming_call",
            "call_id": call_id,
            "caller_id": event["caller_id"],
            "caller_name": event["caller_name"],
            "call_type": event["call_type"],
            "description": event["description"],
        })

    async def handle_call_event(self, content):
        call_id = content.get("call_id")

        try:
            call_id = str(uuid.UUID(str(call_id)))
        except (ValueError, TypeError, AttributeError):
            await self.send_json({
                "type": "error",
                "detail": "Invalid call ID.",
            })
            return

        peer_id = self.active_calls.get(call_id)

        if not peer_id:
            await self.send_json({
                "type": "error",
                "detail": "Call is not active on this connection.",
            })
            return

        if not await can_call_user(self.user.pk, peer_id):
            await self.send_json({
                "type": "error",
                "detail": "Call is no longer authorized.",
            })
            await self.remove_call(call_id)
            return

        event_type = content["type"]
        data = content.get("data", {})

        if not isinstance(data, dict):
            await self.send_json({
                "type": "error",
                "detail": "Invalid call data.",
            })
            return

        await self.channel_layer.group_send(
            f"call_{call_id}",
            {
                "type": "deliver_call_signal",
                "call_id": call_id,
                "event_type": event_type,
                "sender_id": str(self.user.pk),
                "data": data,
            },
        )

        if event_type in ("call_reject", "call_end"):
            await self.remove_call(call_id)

    async def deliver_call_signal(self, event):
        if event["sender_id"] == str(self.user.pk):
            return

        call_id = event.get("call_id")
        event_type = event["event_type"]

        await self.send_json({
            "type": event_type,
            "call_id": call_id,
            "sender_id": event["sender_id"],
            "data": event.get("data", {}),
        })

        if event_type in ("call_reject", "call_end"):
            if call_id:
                await self.remove_call(call_id)

    async def remove_call(self, call_id):
        self.active_calls.pop(call_id, None)
        await self.channel_layer.group_discard(
            f"call_{call_id}",
            self.channel_name,
        )

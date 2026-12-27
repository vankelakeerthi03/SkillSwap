from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction

from .models import Notification


def create_notification(
    recipient,
    event_type,
    title,
    message,
    link="",
    actor=None,
):
    notification = Notification.objects.create(
        recipient=recipient,
        actor=actor,
        event_type=event_type,
        title=title,
        message=message,
        link=link,
    )

    payload = {
        "id": str(notification.id),
        "event_type": notification.event_type,
        "title": notification.title,
        "message": notification.message,
        "link": notification.link,
        "actor": str(notification.actor_id) if notification.actor_id else None,
        "actor_name": notification.actor.full_name if notification.actor else None,
        "is_read": notification.is_read,
        "created_at": notification.created_at.isoformat(),
    }

    def send_notification():
        channel_layer = get_channel_layer()
        if channel_layer is not None:
            async_to_sync(channel_layer.group_send)(
                f"notifications_{recipient.pk}",
                {
                    "type": "notification.created",
                    "notification": payload,
                },
            )

    transaction.on_commit(send_notification)
    return notification

from rest_framework import serializers

from .models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(
        source="actor.full_name",
        read_only=True,
        default=None,
    )

    class Meta:
        model = Notification
        fields = [
            "id",
            "event_type",
            "title",
            "message",
            "link",
            "actor",
            "actor_name",
            "is_read",
            "created_at",
        ]
        read_only_fields = fields

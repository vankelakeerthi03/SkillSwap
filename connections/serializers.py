"""Serializers for peer Connection workflows."""

from rest_framework import serializers

from accounts.models import User

from .models import Connection


class ConnectionPeerSerializer(serializers.ModelSerializer):
    """Privacy-safe peer card for connection lists."""

    profile_picture_url = serializers.SerializerMethodField()
    headline = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "full_name", "profile_picture_url", "is_email_verified", "headline"]
        read_only_fields = fields

    def get_profile_picture_url(self, obj):
        if not obj.profile_picture:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.profile_picture.url)
        return obj.profile_picture.url

    def get_headline(self, obj):
        profile = getattr(obj, "profile", None)
        return profile.headline if profile else ""


class ConnectionSerializer(serializers.ModelSerializer):
    requester = ConnectionPeerSerializer(read_only=True)
    receiver = ConnectionPeerSerializer(read_only=True)
    peer = serializers.SerializerMethodField()

    class Meta:
        model = Connection
        fields = [
            "id",
            "requester",
            "receiver",
            "peer",
            "status",
            "message",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_peer(self, obj):
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            target = obj.receiver if obj.requester_id == request.user.id else obj.requester
            return ConnectionPeerSerializer(target, context=self.context).data
        return None


class ConnectionCreateSerializer(serializers.Serializer):
    receiver_id = serializers.UUIDField()
    message = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")

from rest_framework import serializers

from .models import LearningRoom, RoomMember, RoomMessage


class RoomMemberSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.full_name", read_only=True)
    profile_picture = serializers.ImageField(
        source="user.profile_picture", read_only=True
    )

    class Meta:
        model = RoomMember
        fields = ["id", "user", "user_name", "profile_picture", "status", "joined_at"]
        read_only_fields = fields


class LearningRoomSerializer(serializers.ModelSerializer):
    host_name = serializers.CharField(source="host.full_name", read_only=True)
    member_count = serializers.SerializerMethodField()
    is_member = serializers.SerializerMethodField()

    class Meta:
        model = LearningRoom
        fields = [
            "id", "host", "host_name", "name", "description", "topic",
            "visibility", "max_members", "is_active", "member_count",
            "is_member", "created_at", "updated_at",
        ]
        read_only_fields = [
            "id", "host", "host_name", "is_active",
            "member_count", "is_member", "created_at", "updated_at",
        ]

    def get_member_count(self, obj):
        return obj.members.filter(status=RoomMember.Status.ACTIVE).count()

    def get_is_member(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False
        return obj.members.filter(
            user=request.user,
            status=RoomMember.Status.ACTIVE,
        ).exists()

    def validate_max_members(self, value):
        if not 2 <= value <= 100:
            raise serializers.ValidationError(
                "A room must allow between 2 and 100 members."
            )
        return value


class RoomMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source="sender.full_name", read_only=True)

    class Meta:
        model = RoomMessage
        fields = ["id", "room", "sender", "sender_name", "content", "created_at"]
        read_only_fields = ["id", "room", "sender", "sender_name", "created_at"]

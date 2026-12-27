from rest_framework import serializers
from .models import AvailabilitySlot, Booking
from skills.models import UserSkill


class AvailabilitySlotSerializer(serializers.ModelSerializer):
    mentor_name = serializers.CharField(source="mentor.full_name", read_only=True)
    mentor_skills = serializers.SerializerMethodField()

    def get_mentor_skills(self, obj):
        return list(UserSkill.objects.filter(
            user=obj.mentor,
            skill_type=UserSkill.SkillType.TEACH,
        ).values("id", "name"))

    class Meta:
        model = AvailabilitySlot
        fields = ["id", "mentor", "mentor_name", "mentor_skills", "starts_at", "ends_at", "status", "created_at"]
        read_only_fields = ["id", "mentor", "mentor_name", "status", "created_at"]

    def validate(self, attrs):
        starts_at = attrs.get("starts_at")
        ends_at = attrs.get("ends_at")

        if starts_at and ends_at and ends_at <= starts_at:
            raise serializers.ValidationError({
                "ends_at": "End time must be after start time."
            })

        return attrs


class BookingSerializer(serializers.ModelSerializer):
    learner_name = serializers.CharField(source="learner.full_name", read_only=True)
    mentor_name = serializers.CharField(source="slot.mentor.full_name", read_only=True)
    mentor_id = serializers.UUIDField(source="slot.mentor_id", read_only=True)
    skill_name = serializers.CharField(source="skill.name", read_only=True)
    starts_at = serializers.DateTimeField(source="slot.starts_at", read_only=True)
    ends_at = serializers.DateTimeField(source="slot.ends_at", read_only=True)

    class Meta:
        model = Booking
        fields = [
            "id", "slot", "learner", "learner_name", "mentor_name", "mentor_id",
            "skill", "skill_name", "starts_at", "ends_at",
            "status", "message", "mentor_response",
            "mentor_confirmed_completed", "learner_confirmed_completed",
            "created_at", "updated_at",
        ]
        read_only_fields = [
            "id", "slot", "learner", "learner_name", "mentor_name", "mentor_id",
            "skill_name", "starts_at", "ends_at", "status",
            "mentor_response", "mentor_confirmed_completed",
            "learner_confirmed_completed", "created_at", "updated_at",
        ]

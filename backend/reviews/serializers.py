from rest_framework import serializers

from .models import Review


class ReviewSerializer(serializers.ModelSerializer):
    reviewer_name = serializers.CharField(source="reviewer.full_name", read_only=True)
    reviewee_name = serializers.CharField(source="reviewee.full_name", read_only=True)
    skill_name = serializers.CharField(source="booking.skill.name", read_only=True)

    class Meta:
        model = Review
        fields = [
            "id",
            "booking",
            "reviewer",
            "reviewer_name",
            "reviewee",
            "reviewee_name",
            "skill_name",
            "rating",
            "comment",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "booking",
            "reviewer",
            "reviewer_name",
            "reviewee",
            "reviewee_name",
            "skill_name",
            "created_at",
        ]

    def validate_rating(self, value):
        if not 1 <= value <= 5:
            raise serializers.ValidationError("Rating must be between 1 and 5.")
        return value

    def validate_comment(self, value):
        if len(value) > 1000:
            raise serializers.ValidationError("Comment cannot exceed 1000 characters.")
        return value

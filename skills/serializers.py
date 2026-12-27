"""Serializers for SkillCategory and UserSkill."""

from rest_framework import serializers

from .models import SkillCategory, UserSkill


class SkillCategorySerializer(serializers.ModelSerializer):
    mentor_count = serializers.IntegerField(read_only=True, default=0)
    learner_count = serializers.IntegerField(read_only=True, default=0)
    skill_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = SkillCategory
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "icon",
            "display_order",
            "mentor_count",
            "learner_count",
            "skill_count",
        ]
        read_only_fields = fields


class UserSkillSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    category_slug = serializers.CharField(source="category.slug", read_only=True)
    category_icon = serializers.CharField(source="category.icon", read_only=True)

    class Meta:
        model = UserSkill
        fields = [
            "id",
            "category",
            "category_name",
            "category_slug",
            "category_icon",
            "name",
            "normalized_name",
            "skill_type",
            "proficiency_level",
            "experience_duration",
            "description",
            "learning_goal",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "normalized_name", "created_at", "updated_at"]

    def validate_name(self, value):
        cleaned = " ".join(value.strip().split())
        if len(cleaned) < 2:
            raise serializers.ValidationError("Skill name must be at least 2 characters.")
        return cleaned

    def validate(self, attrs):
        user = self.context["request"].user
        name = attrs.get("name", getattr(self.instance, "name", ""))
        skill_type = attrs.get("skill_type", getattr(self.instance, "skill_type", ""))
        normalized = " ".join(name.strip().split()).lower()

        qs = UserSkill.objects.filter(
            user=user,
            normalized_name=normalized,
            skill_type=skill_type,
        )
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            label = "teaching" if skill_type == UserSkill.SkillType.TEACH else "learning"
            raise serializers.ValidationError(
                {"name": f"You already added '{name.strip()}' to your {label} skills."}
            )
        return attrs


class PublicSkillSummarySerializer(serializers.ModelSerializer):
    """Lightweight privacy-safe skill badge embedded on public mentor profiles."""

    category_name = serializers.CharField(source="category.name", read_only=True)
    category_slug = serializers.CharField(source="category.slug", read_only=True)

    class Meta:
        model = UserSkill
        fields = [
            "id",
            "category",
            "category_name",
            "category_slug",
            "name",
            "skill_type",
            "proficiency_level",
            "experience_duration",
            "description",
            "learning_goal",
        ]
        read_only_fields = fields

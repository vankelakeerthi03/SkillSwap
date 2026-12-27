"""Serializers for private profile editing, completion, and privacy-safe public profiles."""

import json

from django.conf import settings
from PIL import Image
from rest_framework import serializers

from accounts.serializers import ALLOWED_IMAGE_EXTENSIONS
from skills.models import UserSkill
from skills.serializers import PublicSkillSummarySerializer, UserSkillSerializer

from .models import UserProfile


class ProfilePrivateSerializer(serializers.ModelSerializer):
    """Full profile view returned exclusively to the authenticated owner."""

    user_id = serializers.UUIDField(source="user.id", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    full_name = serializers.CharField(source="user.full_name", required=False)
    gender = serializers.CharField(source="user.gender", required=False)
    date_of_birth = serializers.DateField(source="user.date_of_birth", read_only=True)
    is_email_verified = serializers.BooleanField(source="user.is_email_verified", read_only=True)
    role = serializers.CharField(source="user.role", read_only=True)
    profile_picture = serializers.ImageField(write_only=True, required=False, allow_null=True)
    profile_picture_url = serializers.SerializerMethodField()
    completion = serializers.SerializerMethodField()
    teach_skills = serializers.SerializerMethodField()
    learn_skills = serializers.SerializerMethodField()

    class Meta:
        model = UserProfile
        fields = [
            "id",
            "user_id",
            "email",
            "full_name",
            "gender",
            "date_of_birth",
            "is_email_verified",
            "role",
            "profile_picture",
            "profile_picture_url",
            "headline",
            "bio",
            "location",
            "timezone",
            "languages",
            "learning_goals",
            "teaching_experience",
            "preferred_learning_style",
            "preferred_session_duration",
            "availability",
            "experience_level",
            "is_public",
            "show_location",
            "show_learning_interests",
            "show_gender_for_matching",
            "completion",
            "teach_skills",
            "learn_skills",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def get_profile_picture_url(self, obj):
        if not obj.user.profile_picture:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.user.profile_picture.url)
        return obj.user.profile_picture.url

    def _get_skills(self, obj):
        cache = getattr(obj, "_prefetched_skills_cache", None)
        if cache is None:
            cache = list(obj.user.skills.select_related("category").all())
            obj._prefetched_skills_cache = cache
        return cache

    def get_completion(self, obj):
        return obj.calculate_completion(self._get_skills(obj))

    def get_teach_skills(self, obj):
        skills = [s for s in self._get_skills(obj) if s.skill_type == UserSkill.SkillType.TEACH]
        return UserSkillSerializer(skills, many=True, context=self.context).data

    def get_learn_skills(self, obj):
        skills = [s for s in self._get_skills(obj) if s.skill_type == UserSkill.SkillType.LEARN]
        return UserSkillSerializer(skills, many=True, context=self.context).data

    def to_internal_value(self, data):
        # Support multipart FormData submitting JSON strings, comma strings, or repeated keys
        if hasattr(data, "getlist"):
            mutable = data.dict()
            for field_name in ("languages", "availability"):
                values = data.getlist(field_name)
                if len(values) > 1:
                    mutable[field_name] = values
                elif len(values) == 1:
                    mutable[field_name] = self._normalize_string_list(values[0], field_name)
            data = mutable
        elif isinstance(data, dict):
            mutable = dict(data)
            for field_name in ("languages", "availability"):
                if field_name in mutable:
                    mutable[field_name] = self._normalize_string_list(mutable[field_name], field_name)
            data = mutable
        return super().to_internal_value(data)

    def _normalize_string_list(self, value, field_name):
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return []
            if stripped.startswith("["):
                try:
                    value = json.loads(stripped)
                except json.JSONDecodeError as exc:
                    raise serializers.ValidationError({field_name: f"Invalid JSON list for {field_name}."}) from exc
            else:
                value = [item.strip() for item in stripped.split(",") if item.strip()]
        if not isinstance(value, list):
            raise serializers.ValidationError({field_name: f"{field_name} must be a list of strings."})
        cleaned = []
        seen = set()
        for item in value:
            s = str(item).strip()
            if s and s.lower() not in seen:
                seen.add(s.lower())
                cleaned.append(s[:40])
        return cleaned[:20]

    def validate_languages(self, value):
        return self._normalize_string_list(value, "languages")

    def validate_availability(self, value):
        return self._normalize_string_list(value, "availability")

    def validate_profile_picture(self, value):
        if not value:
            return value
        max_bytes = settings.MAX_PROFILE_IMAGE_SIZE_BYTES
        if value.size > max_bytes:
            raise serializers.ValidationError(
                f"Profile picture must be smaller than {max_bytes // (1024 * 1024)} MB."
            )
        ext = value.name.rsplit(".", 1)[-1].lower() if "." in value.name else ""
        if ext not in ALLOWED_IMAGE_EXTENSIONS:
            raise serializers.ValidationError("Only JPG, PNG, and WEBP images are allowed.")
        try:
            img = Image.open(value)
            img.verify()
            value.seek(0)
        except Exception as exc:
            raise serializers.ValidationError("Uploaded file is not a valid image.") from exc
        return value

    def update(self, instance, validated_data):
        user_data = validated_data.pop("user", {})
        profile_picture = validated_data.pop("profile_picture", serializers.empty)

        user = instance.user
        user_dirty = []
        if "full_name" in user_data:
            name = user_data["full_name"].strip()
            if len(name) < 2:
                raise serializers.ValidationError({"full_name": "Full name must be at least 2 characters."})
            user.full_name = name
            user_dirty.append("full_name")
        if "gender" in user_data:
            valid_genders = {choice[0] for choice in user.Gender.choices}
            if user_data["gender"] not in valid_genders:
                raise serializers.ValidationError({"gender": "Invalid gender choice."})
            user.gender = user_data["gender"]
            user_dirty.append("gender")
        if profile_picture is not serializers.empty:
            user.profile_picture = profile_picture
            user_dirty.append("profile_picture")

        if user_dirty:
            user.save(update_fields=[*user_dirty, "updated_at"])

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        return instance


class PublicProfileSerializer(serializers.ModelSerializer):
    """
    Privacy-safe profile returned to other users and directory listings.
    NEVER exposes email, date_of_birth, private settings, or hidden location/interests.
    """

    user_id = serializers.UUIDField(source="user.id", read_only=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    is_email_verified = serializers.BooleanField(source="user.is_email_verified", read_only=True)
    profile_picture_url = serializers.SerializerMethodField()
    location = serializers.SerializerMethodField()
    teach_skills = serializers.SerializerMethodField()
    learn_skills = serializers.SerializerMethodField()
    completion_percentage = serializers.SerializerMethodField()
    connection_status = serializers.SerializerMethodField()
    average_rating = serializers.SerializerMethodField()

    class Meta:
        model = UserProfile
        fields = [
            "id",
            "user_id",
            "full_name",
            "profile_picture_url",
            "is_email_verified",
            "headline",
            "bio",
            "location",
            "timezone",
            "languages",
            "teaching_experience",
            "preferred_learning_style",
            "preferred_session_duration",
            "availability",
            "experience_level",
            "completion_percentage",
            "average_rating",
            "teach_skills",
            "learn_skills",
            "connection_status",
            "created_at",
        ]
        read_only_fields = fields

    def get_profile_picture_url(self, obj):
        if not obj.user.profile_picture:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.user.profile_picture.url)
        return obj.user.profile_picture.url

    def get_location(self, obj):
        return obj.location if obj.show_location else ""

    def _get_skills(self, obj):
        return list(obj.user.skills.all())

    def get_teach_skills(self, obj):
        skills = [s for s in self._get_skills(obj) if s.skill_type == UserSkill.SkillType.TEACH]
        return PublicSkillSummarySerializer(skills, many=True).data

    def get_learn_skills(self, obj):
        if not obj.show_learning_interests:
            return []
        skills = [s for s in self._get_skills(obj) if s.skill_type == UserSkill.SkillType.LEARN]
        return PublicSkillSummarySerializer(skills, many=True).data

    def get_completion_percentage(self, obj):
        return obj.calculate_completion(self._get_skills(obj))["percentage"]

    def get_average_rating(self, obj):
        # Real reviews module lands in Phase 8 — return null honestly until then.
        return None

    def get_connection_status(self, obj):
        conn_map = self.context.get("connection_map")
        if conn_map is not None:
            return conn_map.get(obj.user_id)
        return None

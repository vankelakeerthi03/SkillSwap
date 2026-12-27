"""Serializers for SkillSwap authentication and safe user representation."""

from datetime import date

from django.conf import settings
from django.contrib.auth import authenticate, password_validation
from PIL import Image
from rest_framework import serializers

from .models import User

ALLOWED_IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}


class UserPrivateSerializer(serializers.ModelSerializer):
    """Returned only to the authenticated owner (or admins)."""

    profile_picture_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "full_name",
            "date_of_birth",
            "gender",
            "profile_picture_url",
            "role",
            "is_email_verified",
            "is_suspended",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_profile_picture_url(self, obj):
        if not obj.profile_picture:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.profile_picture.url)
        return obj.profile_picture.url


class PublicUserSerializer(serializers.ModelSerializer):
    """Privacy-safe user summary exposed to other community members. Never leaks email or DOB."""

    profile_picture_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "full_name",
            "profile_picture_url",
            "is_email_verified",
            "created_at",
        ]
        read_only_fields = fields

    def get_profile_picture_url(self, obj):
        if not obj.profile_picture:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.profile_picture.url)
        return obj.profile_picture.url


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)
    profile_picture = serializers.ImageField(required=False, allow_null=True)

    class Meta:
        model = User
        fields = [
            "full_name",
            "email",
            "password",
            "confirm_password",
            "date_of_birth",
            "gender",
            "profile_picture",
        ]

    def validate_email(self, value):
        normalized = value.lower().strip()
        if User.objects.filter(email=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate_full_name(self, value):
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Please enter your full name (at least 2 characters).")
        return cleaned

    def validate_date_of_birth(self, value):
        if value is None:
            raise serializers.ValidationError("Date of birth is required.")
        today = date.today()
        if value >= today:
            raise serializers.ValidationError("Date of birth must be in the past.")
        age = today.year - value.year - ((today.month, today.day) < (value.month, value.day))
        if age < 13:
            raise serializers.ValidationError("You must be at least 13 years old to join SkillSwap.")
        if age > 120:
            raise serializers.ValidationError("Please enter a valid date of birth.")
        return value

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

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})

        temp_user = User(
            email=attrs.get("email", ""),
            full_name=attrs.get("full_name", ""),
        )
        password_validation.validate_password(attrs["password"], user=temp_user)
        return attrs

    def create(self, validated_data):
        validated_data.pop("confirm_password")
        password = validated_data.pop("password")
        email = validated_data.pop("email")
        full_name = validated_data.pop("full_name")
        return User.objects.create_user(
            email=email,
            full_name=full_name,
            password=password,
            **validated_data,
        )


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        email = attrs["email"].lower().strip()
        password = attrs["password"]
        user = authenticate(
            request=self.context.get("request"),
            email=email,
            password=password,
        )
        if not user:
            raise serializers.ValidationError("Invalid email or password.")
        if not user.is_active:
            raise serializers.ValidationError("This account is inactive.")
        if user.is_suspended:
            raise serializers.ValidationError("This account has been suspended. Please contact support.")
        attrs["user"] = user
        return attrs


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class VerifyEmailSerializer(serializers.Serializer):
    token = serializers.CharField()


class ResendVerificationSerializer(serializers.Serializer):
    email = serializers.EmailField()


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()


class ResetPasswordSerializer(serializers.Serializer):
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        password_validation.validate_password(attrs["new_password"])
        return attrs

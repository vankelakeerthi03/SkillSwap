"""Custom user model and hashed auth tokens for SkillSwap."""

from datetime import timedelta
import hashlib
import secrets
import uuid

from django.conf import settings
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone


def user_avatar_upload_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "jpg"
    return f"avatars/{instance.id or 'pending'}/{uuid.uuid4().hex}.{ext}"


class UserManager(BaseUserManager):
    """Manager for email-based SkillSwap User accounts."""

    def create_user(self, email, full_name, password=None, **extra_fields):
        if not email:
            raise ValueError("An email address is required.")
        if not full_name:
            raise ValueError("Full name is required.")

        email = self.normalize_email(email).lower().strip()
        user = self.model(email=email, full_name=full_name.strip(), **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email, full_name, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_email_verified", True)
        extra_fields.setdefault("role", User.Role.ADMIN)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")

        return self.create_user(email, full_name, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    """Primary authenticated user entity."""

    class Gender(models.TextChoices):
        FEMALE = "FEMALE", "Female"
        MALE = "MALE", "Male"
        NON_BINARY = "NON_BINARY", "Non-binary"
        PREFER_NOT_TO_SAY = "PREFER_NOT_TO_SAY", "Prefer not to say"

    class Role(models.TextChoices):
        USER = "USER", "Member"
        ADMIN = "ADMIN", "Administrator"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True, db_index=True)
    full_name = models.CharField(max_length=150)
    date_of_birth = models.DateField(null=True, blank=True)
    gender = models.CharField(
        max_length=24,
        choices=Gender.choices,
        default=Gender.PREFER_NOT_TO_SAY,
        db_index=True,
    )
    profile_picture = models.ImageField(
        upload_to=user_avatar_upload_path,
        null=True,
        blank=True,
    )
    role = models.CharField(
        max_length=12,
        choices=Role.choices,
        default=Role.USER,
        db_index=True,
    )
    is_email_verified = models.BooleanField(default=False, db_index=True)
    is_suspended = models.BooleanField(default=False, db_index=True)
    is_hidden_by_admin = models.BooleanField(default=False, db_index=True)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        db_table = "skillswap_users"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["is_active", "is_email_verified", "is_suspended"]),
            models.Index(fields=["gender", "is_active"]),
        ]

    def __str__(self):
        return f"{self.full_name} <{self.email}>"


def hash_raw_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


class BaseOneTimeToken(models.Model):
    """Abstract single-use, expiring, SHA-256-hashed token."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="%(class)ss",
    )
    token_hash = models.CharField(max_length=64, unique=True, db_index=True)
    expires_at = models.DateTimeField(db_index=True)
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        abstract = True
        ordering = ["-created_at"]

    @property
    def is_valid(self) -> bool:
        return self.used_at is None and self.expires_at > timezone.now()

    @classmethod
    def generate(cls, user, lifetime: timedelta):
        raw_token = secrets.token_urlsafe(32)
        instance = cls.objects.create(
            user=user,
            token_hash=hash_raw_token(raw_token),
            expires_at=timezone.now() + lifetime,
        )
        return instance, raw_token


class EmailVerificationToken(BaseOneTimeToken):
    """Hashed one-time token for confirming user email ownership."""

    class Meta(BaseOneTimeToken.Meta):
        db_table = "skillswap_email_verification_tokens"


class PasswordResetToken(BaseOneTimeToken):
    """Hashed one-time token for resetting forgotten passwords."""

    class Meta(BaseOneTimeToken.Meta):
        db_table = "skillswap_password_reset_tokens"

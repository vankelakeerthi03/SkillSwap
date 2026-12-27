"""Authentication helper services (token issuance, hashing, and email dispatch)."""

from datetime import timedelta
import logging

from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone

from .models import EmailVerificationToken, PasswordResetToken, hash_raw_token

logger = logging.getLogger(__name__)


def issue_email_verification(user) -> str:
    """Invalidate previous unused verification tokens and email a fresh link."""
    now = timezone.now()
    EmailVerificationToken.objects.filter(user=user, used_at__isnull=True).update(
        used_at=now
    )
    lifetime = timedelta(hours=settings.EMAIL_VERIFICATION_HOURS)
    _, raw_token = EmailVerificationToken.generate(user, lifetime)

    verify_url = f"{settings.FRONTEND_URL}/verify-email?token={raw_token}"
    subject = "Verify your SkillSwap email address"
    message = (
        f"Hi {user.full_name},\n\n"
        f"Welcome to SkillSwap — Learn Without Money. Teach Without Limits.\n\n"
        f"Please verify your email address by opening the link below:\n"
        f"{verify_url}\n\n"
        f"This link expires in {settings.EMAIL_VERIFICATION_HOURS} hours.\n"
        f"If you did not create this account, you can safely ignore this email."
    )
    send_mail(
        subject=subject,
        message=message,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
    )
    return raw_token


def consume_email_verification_token(raw_token: str):
    """Validate and consume a verification token atomically. Returns User or None."""
    token_hash = hash_raw_token(raw_token.strip())
    token = (
        EmailVerificationToken.objects.select_related("user")
        .filter(token_hash=token_hash)
        .first()
    )
    if not token or not token.is_valid:
        return None

    now = timezone.now()
    token.used_at = now
    token.save(update_fields=["used_at"])

    user = token.user
    if not user.is_email_verified:
        user.is_email_verified = True
        user.save(update_fields=["is_email_verified", "updated_at"])
    return user


def issue_password_reset(user) -> str:
    """Invalidate prior unused reset tokens and email a new reset link."""
    now = timezone.now()
    PasswordResetToken.objects.filter(user=user, used_at__isnull=True).update(
        used_at=now
    )
    lifetime = timedelta(minutes=settings.PASSWORD_RESET_MINUTES)
    _, raw_token = PasswordResetToken.generate(user, lifetime)

    reset_url = f"{settings.FRONTEND_URL}/reset-password?token={raw_token}"
    subject = "Reset your SkillSwap password"
    message = (
        f"Hi {user.full_name},\n\n"
        f"We received a request to reset your SkillSwap password.\n\n"
        f"Open this link within {settings.PASSWORD_RESET_MINUTES} minutes to set a new password:\n"
        f"{reset_url}\n\n"
        f"If you did not request a password reset, you can safely ignore this email."
    )
    send_mail(
        subject=subject,
        message=message,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
    )
    return raw_token


def consume_password_reset_token(raw_token: str, new_password: str):
    """Validate reset token, update password, and consume token. Returns User or None."""
    token_hash = hash_raw_token(raw_token.strip())
    token = (
        PasswordResetToken.objects.select_related("user")
        .filter(token_hash=token_hash)
        .first()
    )
    if not token or not token.is_valid:
        return None

    user = token.user
    user.set_password(new_password)
    user.save(update_fields=["password", "updated_at"])

    token.used_at = timezone.now()
    token.save(update_fields=["used_at"])
    return user

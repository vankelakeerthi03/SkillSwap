"""API views for authentication, health checks, and live public platform statistics."""

from django.conf import settings
from django.db import connection
from rest_framework import permissions, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

from .models import User
from .serializers import (
    ForgotPasswordSerializer,
    LoginSerializer,
    LogoutSerializer,
    RegisterSerializer,
    ResendVerificationSerializer,
    ResetPasswordSerializer,
    UserPrivateSerializer,
    VerifyEmailSerializer,
)
from .services import (
    consume_email_verification_token,
    consume_password_reset_token,
    issue_email_verification,
    issue_password_reset,
)


def _tokens_for_user(user: User) -> dict:
    refresh = RefreshToken.for_user(user)
    return {
        "refresh": str(refresh),
        "access": str(refresh.access_token),
    }


class HealthCheckView(APIView):
    """Lightweight health check confirming Django and PostgreSQL connectivity."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1;")
                cursor.fetchone()
            db_ok = True
        except Exception:
            db_ok = False

        http_status = status.HTTP_200_OK if db_ok else status.HTTP_503_SERVICE_UNAVAILABLE
        return Response(
            {
                "status": "ok" if db_ok else "degraded",
                "database": "connected" if db_ok else "unreachable",
                "service": "skillswap-api",
            },
            status=http_status,
        )


class PublicStatsView(APIView):
    """
    Returns strictly real database counts for the SkillSwap landing page.
    Never invents or hardcodes fake user or session numbers.
    """

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        from skills.models import SkillCategory, UserSkill

        active_users = User.objects.filter(is_active=True, is_suspended=False)
        active_skills = UserSkill.objects.filter(
            user__is_active=True, user__is_suspended=False
        )
        return Response(
            {
                "total_members": active_users.count(),
                "verified_members": active_users.filter(is_email_verified=True).count(),
                "skill_categories": SkillCategory.objects.count(),
                "active_skills_listed": active_skills.values("normalized_name").distinct().count(),
                "active_mentors": active_skills.filter(skill_type=UserSkill.SkillType.TEACH)
                .values("user")
                .distinct()
                .count(),
                # Populated when Phase 4 bookings/sessions land
                "completed_sessions": 0,
                "open_requests": 0,
            }
        )


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        raw_token = issue_email_verification(user)
        tokens = _tokens_for_user(user)

        payload = {
            "message": "Account created! Please verify your email address.",
            "user": UserPrivateSerializer(user, context={"request": request}).data,
            "tokens": tokens,
        }
        # Only in local DEBUG console-email mode, expose a dev preview link hint
        if settings.DEBUG and settings.EMAIL_BACKEND.endswith("console.EmailBackend"):
            payload["dev_verification_token"] = raw_token

        return Response(payload, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        tokens = _tokens_for_user(user)

        return Response(
            {
                "message": "Welcome back to SkillSwap.",
                "user": UserPrivateSerializer(user, context={"request": request}).data,
                "tokens": tokens,
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            token = RefreshToken(serializer.validated_data["refresh"])
            token.blacklist()
        except TokenError:
            return Response(
                {"detail": "Invalid or already expired refresh token."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({"message": "Logged out successfully."}, status=status.HTTP_200_OK)


class RefreshView(TokenRefreshView):
    permission_classes = [permissions.AllowAny]


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(
            UserPrivateSerializer(request.user, context={"request": request}).data
        )


class VerifyEmailView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = VerifyEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = consume_email_verification_token(serializer.validated_data["token"])
        if not user:
            return Response(
                {"detail": "This verification link is invalid or has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            {
                "message": "Your email has been verified successfully.",
                "user": UserPrivateSerializer(user, context={"request": request}).data,
            },
            status=status.HTTP_200_OK,
        )


class ResendVerificationView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = ResendVerificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].lower().strip()
        user = User.objects.filter(email=email, is_active=True, is_suspended=False).first()

        payload = {
            "message": "If an unverified account exists for that email, a new verification link has been sent."
        }
        if user and not user.is_email_verified:
            raw_token = issue_email_verification(user)
            if settings.DEBUG and settings.EMAIL_BACKEND.endswith("console.EmailBackend"):
                payload["dev_verification_token"] = raw_token

        return Response(payload, status=status.HTTP_200_OK)


class ForgotPasswordView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].lower().strip()
        user = User.objects.filter(email=email, is_active=True, is_suspended=False).first()

        payload = {
            "message": "If an account exists for that email, a password reset link has been sent."
        }
        if user:
            raw_token = issue_password_reset(user)
            if settings.DEBUG and settings.EMAIL_BACKEND.endswith("console.EmailBackend"):
                payload["dev_reset_token"] = raw_token

        return Response(payload, status=status.HTTP_200_OK)


class ResetPasswordView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = consume_password_reset_token(
            serializer.validated_data["token"],
            serializer.validated_data["new_password"],
        )
        if not user:
            return Response(
                {"detail": "This password reset link is invalid or has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            {"message": "Your password has been updated. You can now log in."},
            status=status.HTTP_200_OK,
        )

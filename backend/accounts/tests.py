"""Automated tests for SkillSwap Phase 1 authentication and public stats APIs."""

from datetime import date, timedelta
from io import BytesIO

from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from .models import EmailVerificationToken, PasswordResetToken, User


def _make_test_image(name="avatar.png", size=(64, 64), fmt="PNG"):
    buffer = BytesIO()
    Image.new("RGB", size, color=(139, 92, 246)).save(buffer, format=fmt)
    buffer.seek(0)
    return SimpleUploadedFile(name, buffer.read(), content_type=f"image/{fmt.lower()}")


class AuthenticationTests(APITestCase):
    def setUp(self):
        self.register_url = reverse("auth-register")
        self.login_url = reverse("auth-login")
        self.logout_url = reverse("auth-logout")
        self.refresh_url = reverse("auth-refresh")
        self.me_url = reverse("auth-me")
        self.verify_url = reverse("auth-verify-email")
        self.resend_url = reverse("auth-resend-verification")
        self.forgot_url = reverse("auth-forgot-password")
        self.reset_url = reverse("auth-reset-password")
        self.stats_url = reverse("api-public-stats")
        self.health_url = reverse("api-health")

        self.valid_payload = {
            "full_name": "Aarav Mehta",
            "email": "aarav@example.com",
            "password": "StrongPassword!99",
            "confirm_password": "StrongPassword!99",
            "date_of_birth": "1999-05-14",
            "gender": "MALE",
        }

    def test_health_check_reports_connected_postgres(self):
        res = self.client.get(self.health_url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["status"], "ok")
        self.assertEqual(res.data["database"], "connected")

    def test_registration_creates_user_and_sends_verification_email(self):
        payload = {**self.valid_payload, "profile_picture": _make_test_image()}
        res = self.client.post(self.register_url, payload, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertIn("tokens", res.data)
        self.assertIn("access", res.data["tokens"])
        self.assertIn("refresh", res.data["tokens"])
        self.assertNotIn("password", res.data["user"])
        self.assertFalse(res.data["user"]["is_email_verified"])
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("verify-email?token=", mail.outbox[0].body)

        user = User.objects.get(email="aarav@example.com")
        self.assertTrue(user.check_password("StrongPassword!99"))
        self.assertNotEqual(user.password, "StrongPassword!99")

    def test_registration_rejects_duplicate_email(self):
        self.client.post(self.register_url, self.valid_payload, format="json")
        res = self.client.post(
            self.register_url,
            {**self.valid_payload, "email": "AARAV@EXAMPLE.COM"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", res.data)

    def test_registration_rejects_mismatched_passwords_and_underage_user(self):
        bad_pw = {**self.valid_payload, "confirm_password": "WrongPassword!99"}
        res = self.client.post(self.register_url, bad_pw, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("confirm_password", res.data)

        underage_dob = (date.today() - timedelta(days=365 * 10)).isoformat()
        res_age = self.client.post(
            self.register_url,
            {**self.valid_payload, "email": "kid@example.com", "date_of_birth": underage_dob},
            format="json",
        )
        self.assertEqual(res_age.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("date_of_birth", res_age.data)

    def test_login_me_refresh_and_logout_blacklist(self):
        self.client.post(self.register_url, self.valid_payload, format="json")

        # Bad password fails
        bad_login = self.client.post(
            self.login_url,
            {"email": "aarav@example.com", "password": "wrong"},
            format="json",
        )
        self.assertEqual(bad_login.status_code, status.HTTP_400_BAD_REQUEST)

        # Good login succeeds
        login = self.client.post(
            self.login_url,
            {"email": "aarav@example.com", "password": "StrongPassword!99"},
            format="json",
        )
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        access = login.data["tokens"]["access"]
        refresh = login.data["tokens"]["refresh"]

        # Unauthenticated /me/ fails
        unauth = self.client.get(self.me_url)
        self.assertEqual(unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        # Authenticated /me/ succeeds
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        me = self.client.get(self.me_url)
        self.assertEqual(me.status_code, status.HTTP_200_OK)
        self.assertEqual(me.data["email"], "aarav@example.com")

        # Refresh works and rotates token
        refreshed = self.client.post(self.refresh_url, {"refresh": refresh}, format="json")
        self.assertEqual(refreshed.status_code, status.HTTP_200_OK)
        new_refresh = refreshed.data["refresh"]

        # Logout blacklists new refresh token
        logout = self.client.post(self.logout_url, {"refresh": new_refresh}, format="json")
        self.assertEqual(logout.status_code, status.HTTP_200_OK)

        # Reusing blacklisted refresh token fails
        reuse = self.client.post(self.refresh_url, {"refresh": new_refresh}, format="json")
        self.assertEqual(reuse.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_suspended_user_cannot_log_in(self):
        User.objects.create_user(
            email="blocked@example.com",
            full_name="Blocked User",
            password="StrongPassword!99",
            date_of_birth="1995-01-01",
            is_suspended=True,
        )
        res = self.client.post(
            self.login_url,
            {"email": "blocked@example.com", "password": "StrongPassword!99"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def _extract_token_from_last_email(self):
        import re
        match = re.search(r"token=([A-Za-z0-9_\-]+)", mail.outbox[-1].body)
        self.assertIsNotNone(match, "Expected token query parameter in email body.")
        return match.group(1)

    def test_email_verification_and_single_use_and_expiry(self):
        reg = self.client.post(self.register_url, self.valid_payload, format="json")
        # In test mode (DEBUG=False), dev tokens must NEVER leak in HTTP response
        self.assertNotIn("dev_verification_token", reg.data)
        raw_token = self._extract_token_from_last_email()

        # Raw token is NOT stored in DB
        self.assertFalse(
            EmailVerificationToken.objects.filter(token_hash=raw_token).exists()
        )

        # First use succeeds
        res = self.client.post(self.verify_url, {"token": raw_token}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data["user"]["is_email_verified"])

        # Reusing token fails
        reuse = self.client.post(self.verify_url, {"token": raw_token}, format="json")
        self.assertEqual(reuse.status_code, status.HTTP_400_BAD_REQUEST)

        # Expired token fails
        user2 = User.objects.create_user(
            email="late@example.com",
            full_name="Late Verifier",
            password="StrongPassword!99",
            date_of_birth="1998-03-03",
        )
        token_obj, expired_raw = EmailVerificationToken.generate(user2, timedelta(hours=1))
        token_obj.expires_at = timezone.now() - timedelta(minutes=1)
        token_obj.save(update_fields=["expires_at"])

        expired = self.client.post(self.verify_url, {"token": expired_raw}, format="json")
        self.assertEqual(expired.status_code, status.HTTP_400_BAD_REQUEST)

    def test_forgot_and_reset_password_flow(self):
        self.client.post(self.register_url, self.valid_payload, format="json")
        forgot = self.client.post(
            self.forgot_url, {"email": "aarav@example.com"}, format="json"
        )
        self.assertEqual(forgot.status_code, status.HTTP_200_OK)
        self.assertNotIn("dev_reset_token", forgot.data)
        raw_token = self._extract_token_from_last_email()
        self.assertFalse(PasswordResetToken.objects.filter(token_hash=raw_token).exists())

        reset = self.client.post(
            self.reset_url,
            {
                "token": raw_token,
                "new_password": "EvenStronger!2026",
                "confirm_password": "EvenStronger!2026",
            },
            format="json",
        )
        self.assertEqual(reset.status_code, status.HTTP_200_OK)

        # Old password fails; new password succeeds
        old_login = self.client.post(
            self.login_url,
            {"email": "aarav@example.com", "password": "StrongPassword!99"},
            format="json",
        )
        self.assertEqual(old_login.status_code, status.HTTP_400_BAD_REQUEST)

        new_login = self.client.post(
            self.login_url,
            {"email": "aarav@example.com", "password": "EvenStronger!2026"},
            format="json",
        )
        self.assertEqual(new_login.status_code, status.HTTP_200_OK)

        # Reusing reset token fails
        reuse = self.client.post(
            self.reset_url,
            {
                "token": raw_token,
                "new_password": "AnotherPassword!2026",
                "confirm_password": "AnotherPassword!2026",
            },
            format="json",
        )
        self.assertEqual(reuse.status_code, status.HTTP_400_BAD_REQUEST)

    def test_public_stats_reflect_exact_database_counts(self):
        initial = self.client.get(self.stats_url)
        self.assertEqual(initial.status_code, status.HTTP_200_OK)
        self.assertEqual(initial.data["total_members"], 0)
        self.assertEqual(initial.data["verified_members"], 0)

        self.client.post(self.register_url, self.valid_payload, format="json")
        raw_token = self._extract_token_from_last_email()
        after_reg = self.client.get(self.stats_url)
        self.assertEqual(after_reg.data["total_members"], 1)
        self.assertEqual(after_reg.data["verified_members"], 0)

        self.client.post(self.verify_url, {"token": raw_token}, format="json")
        after_verify = self.client.get(self.stats_url)
        self.assertEqual(after_verify.data["total_members"], 1)
        self.assertEqual(after_verify.data["verified_members"], 1)

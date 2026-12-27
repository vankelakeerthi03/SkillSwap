from rest_framework import status
from rest_framework.test import APITestCase
from django.urls import reverse

from accounts.models import User


class AdministrationAPITests(APITestCase):
    def setUp(self):
        self.dashboard_url = reverse("admin-dashboard")
        self.analytics_url = reverse("admin-analytics")

        self.member = User.objects.create_user(
            email="admin-test-member@example.com",
            full_name="Regular Member",
            password="StrongPassword!99",
        )
        self.admin = User.objects.create_user(
            email="admin-test-admin@example.com",
            full_name="Platform Admin",
            password="StrongPassword!99",
            is_staff=True,
            role=User.Role.ADMIN,
        )

    def test_anonymous_user_cannot_access_admin_dashboard(self):
        response = self.client.get(self.dashboard_url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_regular_user_cannot_access_admin_dashboard(self):
        self.client.force_authenticate(self.member)
        response = self.client.get(self.dashboard_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_can_access_dashboard(self):
        self.client.force_authenticate(self.admin)
        response = self.client.get(self.dashboard_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("users", response.data)
        self.assertIn("bookings", response.data)
        self.assertIn("recent_users", response.data)

    def test_admin_can_access_analytics(self):
        self.client.force_authenticate(self.admin)
        response = self.client.get(self.analytics_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["period"]["days"], 30)
        self.assertEqual(len(response.data["registrations"]), 30)
        self.assertEqual(len(response.data["bookings"]), 30)
        self.assertEqual(len(response.data["reviews"]), 30)

    def test_regular_user_cannot_access_analytics(self):
        self.client.force_authenticate(self.member)
        response = self.client.get(self.analytics_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

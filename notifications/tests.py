from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from .models import Notification


class NotificationTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="notify_user@example.com",
            full_name="Notification User",
            password="StrongPassword!99",
            date_of_birth="1998-01-01",
        )
        self.other = User.objects.create_user(
            email="notify_other@example.com",
            full_name="Other User",
            password="StrongPassword!99",
            date_of_birth="1999-01-01",
        )

        self.notification = Notification.objects.create(
            recipient=self.user,
            event_type="booking_request",
            title="New Booking",
            message="You received a booking request.",
            link="/bookings",
        )

        self.other_notification = Notification.objects.create(
            recipient=self.other,
            event_type="new_message",
            title="New Message",
            message="You received a message.",
        )

        self.url = reverse("notification-list")

    def test_user_only_sees_own_notifications(self):
        self.client.force_authenticate(self.user)
        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["notifications"]), 1)
        self.assertEqual(response.data["unread_count"], 1)

    def test_user_can_mark_notification_as_read(self):
        self.client.force_authenticate(self.user)
        response = self.client.post(
            reverse("notification-read", args=[self.notification.id])
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.notification.refresh_from_db()
        self.assertTrue(self.notification.is_read)

    def test_user_can_mark_all_notifications_as_read(self):
        Notification.objects.create(
            recipient=self.user,
            event_type="connection_request",
            title="New Connection",
            message="Someone sent a connection request.",
        )

        self.client.force_authenticate(self.user)
        response = self.client.post(reverse("notification-read-all"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["updated_count"], 2)
        self.assertEqual(
            Notification.objects.filter(
                recipient=self.user,
                is_read=False,
            ).count(),
            0,
        )

    def test_user_cannot_mark_other_users_notification_as_read(self):
        self.client.force_authenticate(self.user)
        response = self.client.post(
            reverse("notification-read", args=[self.other_notification.id])
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.other_notification.refresh_from_db()
        self.assertFalse(self.other_notification.is_read)



    def test_user_can_clear_only_own_read_notifications(self):
        self.notification.is_read = True
        self.notification.save(update_fields=["is_read"])

        self.client.force_authenticate(self.user)
        response = self.client.delete(reverse("notification-clear-read"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["deleted_count"], 1)
        self.assertFalse(
            Notification.objects.filter(pk=self.notification.pk).exists()
        )
        self.assertTrue(
            Notification.objects.filter(pk=self.other_notification.pk).exists()
        )

    def test_clear_read_does_not_delete_unread_notifications(self):
        self.client.force_authenticate(self.user)
        response = self.client.delete(reverse("notification-clear-read"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(
            Notification.objects.filter(pk=self.notification.pk).exists()
        )
        self.assertEqual(response.data["deleted_count"], 0)

"""Automated tests for SkillSwap Connection workflows, uniqueness, and authorization."""

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User

from .models import Connection


class ConnectionTests(APITestCase):
    def setUp(self):
        self.alice = User.objects.create_user(
            email="alice_c@example.com",
            full_name="Alice Connect",
            password="StrongPassword!99",
            date_of_birth="1997-01-01",
        )
        self.bob = User.objects.create_user(
            email="bob_c@example.com",
            full_name="Bob Connect",
            password="StrongPassword!99",
            date_of_birth="1996-01-01",
        )
        self.eve = User.objects.create_user(
            email="eve_c@example.com",
            full_name="Eve ThirdParty",
            password="StrongPassword!99",
            date_of_birth="1995-01-01",
        )

    def test_self_connection_is_blocked(self):
        self.client.force_authenticate(self.alice)
        res = self.client.post(
            reverse("connections-list-create"),
            {"receiver_id": str(self.alice.id)},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_duplicate_connection_prevented_both_directions(self):
        self.client.force_authenticate(self.alice)
        first = self.client.post(
            reverse("connections-list-create"),
            {"receiver_id": str(self.bob.id), "message": "Let's exchange Python & SQL!"},
            format="json",
        )
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)

        # Same direction duplicate blocked
        dup1 = self.client.post(
            reverse("connections-list-create"),
            {"receiver_id": str(self.bob.id)},
            format="json",
        )
        self.assertEqual(dup1.status_code, status.HTTP_409_CONFLICT)

        # Reverse direction duplicate blocked while pending
        self.client.force_authenticate(self.bob)
        dup2 = self.client.post(
            reverse("connections-list-create"),
            {"receiver_id": str(self.alice.id)},
            format="json",
        )
        self.assertEqual(dup2.status_code, status.HTTP_409_CONFLICT)

    def test_accept_reject_cancel_authorization_and_lists(self):
        self.client.force_authenticate(self.alice)
        created = self.client.post(
            reverse("connections-list-create"),
            {"receiver_id": str(self.bob.id)},
            format="json",
        )
        conn_id = created.data["id"]

        # Eve cannot accept or reject
        self.client.force_authenticate(self.eve)
        self.assertEqual(
            self.client.post(reverse("connections-accept", args=[conn_id])).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(reverse("connections-reject", args=[conn_id])).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Requester (Alice) cannot accept her own request
        self.client.force_authenticate(self.alice)
        self.assertEqual(
            self.client.post(reverse("connections-accept", args=[conn_id])).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.get(reverse("connections-outgoing")).data["count"],
            1,
        )

        # Receiver (Bob) sees incoming and accepts
        self.client.force_authenticate(self.bob)
        self.assertEqual(
            self.client.get(reverse("connections-incoming")).data["count"],
            1,
        )
        accept = self.client.post(reverse("connections-accept", args=[conn_id]))
        self.assertEqual(accept.status_code, status.HTTP_200_OK)
        self.assertEqual(accept.data["status"], Connection.Status.ACCEPTED)

        # Both see accepted connection
        self.assertEqual(
            self.client.get(reverse("connections-list-create")).data["count"],
            1,
        )
        self.client.force_authenticate(self.alice)
        self.assertEqual(
            self.client.get(reverse("connections-list-create")).data["count"],
            1,
        )

        # Cancel flow on another request
        req2 = self.client.post(
            reverse("connections-list-create"),
            {"receiver_id": str(self.eve.id)},
            format="json",
        )
        cancel = self.client.post(reverse("connections-cancel", args=[req2.data["id"]]))
        self.assertEqual(cancel.status_code, status.HTTP_200_OK)
        self.assertEqual(cancel.data["status"], Connection.Status.CANCELLED)

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from connections.models import Connection
from .models import Conversation, Message


class MessagingAPITests(APITestCase):
    def setUp(self):
        self.alice = User.objects.create_user(
            email="alice_chat@example.com",
            full_name="Alice Chat",
            password="StrongPassword!99",
            date_of_birth="1997-01-01",
        )
        self.bob = User.objects.create_user(
            email="bob_chat@example.com",
            full_name="Bob Chat",
            password="StrongPassword!99",
            date_of_birth="1996-01-01",
        )
        self.eve = User.objects.create_user(
            email="eve_chat@example.com",
            full_name="Eve Chat",
            password="StrongPassword!99",
            date_of_birth="1995-01-01",
        )

        self.accepted_connection = Connection.objects.create(
            requester=self.alice,
            receiver=self.bob,
            status=Connection.Status.ACCEPTED,
        )
        self.pending_connection = Connection.objects.create(
            requester=self.alice,
            receiver=self.eve,
            status=Connection.Status.PENDING,
        )

        self.conversation = Conversation.objects.create(
            connection=self.accepted_connection
        )
        self.messages_url = reverse(
            "conversation-messages",
            args=[self.conversation.id],
        )

    def test_accepted_users_can_list_conversations(self):
        self.client.force_authenticate(self.alice)

        response = self.client.get(reverse("conversation-list"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(
            response.data[0]["connection_id"],
            str(self.accepted_connection.id),
        )
        self.assertEqual(response.data[0]["peer"]["full_name"], "Bob Chat")

    def test_accepted_users_can_send_and_read_messages(self):
        self.client.force_authenticate(self.alice)

        sent = self.client.post(
            self.messages_url,
            {"content": "Hello Bob!"},
            format="json",
        )

        self.assertEqual(sent.status_code, status.HTTP_201_CREATED)
        self.assertEqual(sent.data["content"], "Hello Bob!")
        self.assertEqual(sent.data["sender_id"], str(self.alice.id))

        self.client.force_authenticate(self.bob)
        received = self.client.get(self.messages_url)

        self.assertEqual(received.status_code, status.HTTP_200_OK)
        self.assertEqual(len(received.data), 1)
        self.assertEqual(received.data[0]["content"], "Hello Bob!")

    def test_third_party_user_cannot_access_conversation(self):
        self.client.force_authenticate(self.eve)

        response = self.client.get(self.messages_url)

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_pending_connection_cannot_access_chat(self):
        pending_conversation = Conversation.objects.create(
            connection=self.pending_connection
        )
        url = reverse(
            "conversation-messages",
            args=[pending_conversation.id],
        )

        self.client.force_authenticate(self.alice)
        response = self.client.get(url)

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_pending_connection_is_not_listed_as_conversation(self):
        self.client.force_authenticate(self.alice)

        response = self.client.get(reverse("conversation-list"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertNotEqual(
            response.data[0]["connection_id"],
            str(self.pending_connection.id),
        )

    def test_empty_message_is_rejected(self):
        self.client.force_authenticate(self.alice)

        response = self.client.post(
            self.messages_url,
            {"content": "   "},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Message.objects.count(), 0)

    def test_message_over_5000_characters_is_rejected(self):
        self.client.force_authenticate(self.alice)

        response = self.client.post(
            self.messages_url,
            {"content": "x" * 5001},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Message.objects.count(), 0)

    def test_unauthenticated_user_cannot_access_messaging(self):
        self.client.force_authenticate(user=None)

        response = self.client.get(reverse("conversation-list"))

        self.assertEqual(
            response.status_code,
            status.HTTP_401_UNAUTHORIZED,
        )


from asgiref.sync import async_to_sync
from channels.db import database_sync_to_async
from channels.layers import InMemoryChannelLayer
from channels.testing import WebsocketCommunicator
from django.test import TransactionTestCase, override_settings
from rest_framework_simplejwt.tokens import AccessToken


@override_settings(
    CHANNEL_LAYERS={
        "default": {
            "BACKEND": "channels.layers.InMemoryChannelLayer",
        }
    }
)
class MessagingWebSocketTests(TransactionTestCase):
    def setUp(self):
        self.alice = User.objects.create_user(
            email="alice_ws@example.com",
            full_name="Alice WebSocket",
            password="StrongPassword!99",
            date_of_birth="1997-01-01",
        )
        self.bob = User.objects.create_user(
            email="bob_ws@example.com",
            full_name="Bob WebSocket",
            password="StrongPassword!99",
            date_of_birth="1996-01-01",
        )
        self.eve = User.objects.create_user(
            email="eve_ws@example.com",
            full_name="Eve WebSocket",
            password="StrongPassword!99",
            date_of_birth="1995-01-01",
        )

        connection = Connection.objects.create(
            requester=self.alice,
            receiver=self.bob,
            status=Connection.Status.ACCEPTED,
        )
        self.conversation = Conversation.objects.create(
            connection=connection
        )

    def websocket_url(self, user):
        token = str(AccessToken.for_user(user))
        return (
            f"/ws/chat/{self.conversation.id}/"
            f"?token={token}"
        )

    def test_accepted_users_exchange_real_time_messages(self):
        async_to_sync(self._test_message_delivery)()

    async def _test_message_delivery(self):
        from config.asgi import application

        alice_socket = WebsocketCommunicator(
            application,
            self.websocket_url(self.alice),
        )
        bob_socket = WebsocketCommunicator(
            application,
            self.websocket_url(self.bob),
        )

        alice_connected, _ = await alice_socket.connect()
        bob_connected, _ = await bob_socket.connect()

        self.assertTrue(alice_connected)
        self.assertTrue(bob_connected)

        try:
            await alice_socket.send_json_to({
                "content": "Hello Bob in real time!",
            })

            alice_response = await alice_socket.receive_json_from()
            bob_response = await bob_socket.receive_json_from()

            self.assertEqual(alice_response["type"], "message")
            self.assertEqual(bob_response["type"], "message")
            self.assertEqual(
                bob_response["message"]["content"],
                "Hello Bob in real time!",
            )
            self.assertEqual(
                alice_response["message"]["id"],
                bob_response["message"]["id"],
            )

            message_count = await database_sync_to_async(
                Message.objects.filter(
                    conversation=self.conversation
                ).count
            )()
            self.assertEqual(message_count, 1)
        finally:
            await alice_socket.disconnect()
            await bob_socket.disconnect()

    def test_unconnected_user_is_rejected_from_websocket(self):
        async_to_sync(self._test_unauthorized_socket)()

    async def _test_unauthorized_socket(self):
        from config.asgi import application

        socket = WebsocketCommunicator(
            application,
            self.websocket_url(self.eve),
        )

        connected, _ = await socket.connect()
        self.assertFalse(connected)

    def test_missing_token_is_rejected(self):
        async_to_sync(self._test_missing_token)()

    async def _test_missing_token(self):
        from config.asgi import application

        socket = WebsocketCommunicator(
            application,
            f"/ws/chat/{self.conversation.id}/",
        )

        connected, _ = await socket.connect()
        self.assertFalse(connected)

    def test_call_offer_is_delivered_to_other_participant(self):
        async_to_sync(self._test_call_offer_delivery)()

    async def _test_call_offer_delivery(self):
        from config.asgi import application

        alice_socket = WebsocketCommunicator(
            application,
            self.websocket_url(self.alice),
        )
        bob_socket = WebsocketCommunicator(
            application,
            self.websocket_url(self.bob),
        )

        alice_connected, _ = await alice_socket.connect()
        bob_connected, _ = await bob_socket.connect()

        self.assertTrue(alice_connected)
        self.assertTrue(bob_connected)

        try:
            await alice_socket.send_json_to({
                "type": "call_offer",
                "data": {
                    "offer": {"type": "offer", "sdp": "test-sdp"},
                    "call_type": "video",
                },
            })

            response = await bob_socket.receive_json_from()

            self.assertEqual(response["type"], "call_signal")
            self.assertEqual(response["event_type"], "call_offer")
            self.assertEqual(response["data"]["call_type"], "video")
            self.assertEqual(response["sender_id"], str(self.alice.id))
        finally:
            await alice_socket.disconnect()
            await bob_socket.disconnect()


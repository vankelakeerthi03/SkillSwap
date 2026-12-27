from asgiref.sync import async_to_sync
from django.urls import reverse
from channels.layers import InMemoryChannelLayer
from channels.testing import WebsocketCommunicator
from channels.routing import URLRouter
from django.test import TransactionTestCase, override_settings
from django.urls import path
from config.asgi import application
from messaging.middleware import JwtAuthMiddleware
from .consumers import LearningRoomConsumer
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User

from .models import LearningRoom, RoomMember, RoomMessage


class LearningRoomAPITests(APITestCase):
    def setUp(self):
        self.host = User.objects.create_user(
            email="room_host@example.com",
            full_name="Room Host",
            password="StrongPassword!99",
        )
        self.member = User.objects.create_user(
            email="room_member@example.com",
            full_name="Room Member",
            password="StrongPassword!99",
        )
        self.outsider = User.objects.create_user(
            email="room_outsider@example.com",
            full_name="Room Outsider",
            password="StrongPassword!99",
        )

        self.room = LearningRoom.objects.create(
            host=self.host,
            name="Python Learning",
            description="Learn Python together",
            topic="Python",
            max_members=3,
        )
        RoomMember.objects.create(room=self.room, user=self.host)

        self.rooms_url = reverse("learning-room-list-create")
        self.join_url = reverse(
            "learning-room-action", args=[self.room.id, "join"]
        )
        self.leave_url = reverse(
            "learning-room-action", args=[self.room.id, "leave"]
        )
        self.members_url = reverse(
            "learning-room-members", args=[self.room.id]
        )
        self.messages_url = reverse(
            "learning-room-messages", args=[self.room.id]
        )

    def test_authenticated_user_can_create_room(self):
        self.client.force_authenticate(self.member)

        response = self.client.post(
            self.rooms_url,
            {
                "name": "Django Study Group",
                "description": "Practice Django",
                "topic": "Django",
                "visibility": "PUBLIC",
                "max_members": 10,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(LearningRoom.objects.count(), 2)
        self.assertTrue(
            RoomMember.objects.filter(
                room_id=response.data["id"],
                user=self.member,
                status=RoomMember.Status.ACTIVE,
            ).exists()
        )

    def test_public_room_can_be_joined_and_left(self):
        self.client.force_authenticate(self.member)

        joined = self.client.post(self.join_url)
        self.assertEqual(joined.status_code, status.HTTP_200_OK)

        membership = RoomMember.objects.get(room=self.room, user=self.member)
        self.assertEqual(membership.status, RoomMember.Status.ACTIVE)

        left = self.client.post(self.leave_url)
        self.assertEqual(left.status_code, status.HTTP_200_OK)

        membership.refresh_from_db()
        self.assertEqual(membership.status, RoomMember.Status.LEFT)

    def test_room_members_are_listed(self):
        self.client.force_authenticate(self.host)

        response = self.client.get(self.members_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["user_name"], "Room Host")

    def test_room_members_can_send_and_read_messages(self):
        RoomMember.objects.create(room=self.room, user=self.member)
        self.client.force_authenticate(self.member)

        sent = self.client.post(
            self.messages_url,
            {"content": "Hello everyone!"},
            format="json",
        )

        self.assertEqual(sent.status_code, status.HTTP_201_CREATED)
        self.assertEqual(sent.data["content"], "Hello everyone!")

        received = self.client.get(self.messages_url)

        self.assertEqual(received.status_code, status.HTTP_200_OK)
        self.assertEqual(len(received.data), 1)
        self.assertEqual(received.data[0]["sender_name"], "Room Member")

    def test_non_member_cannot_access_room_messages(self):
        self.client.force_authenticate(self.outsider)

        response = self.client.get(self.messages_url)

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_private_room_rejects_non_host_join(self):
        self.room.visibility = LearningRoom.Visibility.PRIVATE
        self.room.save()

        self.client.force_authenticate(self.member)
        response = self.client.post(self.join_url)

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_full_room_rejects_new_members(self):
        self.room.max_members = 2
        self.room.save()

        RoomMember.objects.create(room=self.room, user=self.member)

        self.client.force_authenticate(self.outsider)
        response = self.client.post(self.join_url)

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)

    def test_host_cannot_leave_own_room(self):
        self.client.force_authenticate(self.host)

        response = self.client.post(self.leave_url)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_empty_message_is_rejected(self):
        self.client.force_authenticate(self.host)

        response = self.client.post(
            self.messages_url,
            {"content": "   "},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(RoomMessage.objects.count(), 0)


@override_settings(
    CHANNEL_LAYERS={
        "default": {
            "BACKEND": "channels.layers.InMemoryChannelLayer",
        }
    }
)
class LearningRoomWebSocketTests(TransactionTestCase):
    def setUp(self):
        self.host = User.objects.create_user(
            email="ws_host@example.com",
            full_name="WebSocket Host",
            password="StrongPassword!99",
        )
        self.member = User.objects.create_user(
            email="ws_member@example.com",
            full_name="WebSocket Member",
            password="StrongPassword!99",
        )
        self.outsider = User.objects.create_user(
            email="ws_outsider@example.com",
            full_name="WebSocket Outsider",
            password="StrongPassword!99",
        )

        self.room = LearningRoom.objects.create(
            host=self.host,
            name="WebSocket Python Room",
            topic="Python",
        )
        RoomMember.objects.create(room=self.room, user=self.host)
        RoomMember.objects.create(room=self.room, user=self.member)

    def get_websocket_url(self, user):
        from rest_framework_simplejwt.tokens import AccessToken

        token = str(AccessToken.for_user(user))
        return f"/ws/learning-rooms/{self.room.id}/?token={token}"

    def test_active_member_can_connect(self):
        async_to_sync(self._test_active_member_can_connect)()

    async def _test_active_member_can_connect(self):
        communicator = WebsocketCommunicator(
            application,
            self.get_websocket_url(self.member),
        )
        connected, _ = await communicator.connect()

        self.assertTrue(connected)

        response = await communicator.receive_json_from()
        self.assertEqual(response["type"], "connected")
        self.assertEqual(response["room_id"], str(self.room.id))

        await communicator.disconnect()

    def test_room_message_is_broadcast_to_members(self):
        async_to_sync(self._test_room_message_is_broadcast_to_members)()
        self.assertEqual(
            RoomMessage.objects.filter(room=self.room).count(),
            1,
        )

    async def _test_room_message_is_broadcast_to_members(self):
        host_socket = WebsocketCommunicator(
            application,
            self.get_websocket_url(self.host),
        )
        member_socket = WebsocketCommunicator(
            application,
            self.get_websocket_url(self.member),
        )

        host_connected, _ = await host_socket.connect()
        member_connected, _ = await member_socket.connect()

        self.assertTrue(host_connected)
        self.assertTrue(member_connected)

        await host_socket.receive_json_from()
        await member_socket.receive_json_from()

        await member_socket.send_json_to({
            "content": "Hello Learning Room!",
        })

        host_response = await host_socket.receive_json_from()
        member_response = await member_socket.receive_json_from()

        self.assertEqual(host_response["type"], "message")
        self.assertEqual(member_response["type"], "message")
        self.assertEqual(
            host_response["message"]["content"],
            "Hello Learning Room!",
        )
        self.assertEqual(
            member_response["message"]["content"],
            "Hello Learning Room!",
        )

        await host_socket.disconnect()
        await member_socket.disconnect()

    def test_non_member_connection_is_rejected(self):
        async_to_sync(self._test_non_member_connection_is_rejected)()

    async def _test_non_member_connection_is_rejected(self):
        communicator = WebsocketCommunicator(
            application,
            self.get_websocket_url(self.outsider),
        )
        connected, close_code = await communicator.connect()

        self.assertFalse(connected)
        self.assertEqual(close_code, 4403)

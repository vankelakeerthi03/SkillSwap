"""ASGI config for SkillSwap HTTP and authenticated WebSockets."""

import os

from channels.routing import ProtocolTypeRouter, URLRouter
from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

django_asgi_app = get_asgi_application()

from messaging.middleware import JwtAuthMiddlewareStack
from messaging.routing import websocket_urlpatterns
from learning_rooms.routing import websocket_urlpatterns as learning_room_websocket_urlpatterns
from notifications.routing import websocket_urlpatterns as notification_websocket_urlpatterns
from calls.routing import websocket_urlpatterns as call_websocket_urlpatterns

application = ProtocolTypeRouter({
    "http": django_asgi_app,
    "websocket": JwtAuthMiddlewareStack(
        URLRouter(websocket_urlpatterns + learning_room_websocket_urlpatterns + notification_websocket_urlpatterns + call_websocket_urlpatterns)
    ),
})

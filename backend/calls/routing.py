from django.urls import path

from .consumers import GlobalCallConsumer

websocket_urlpatterns = [
    path(
        "ws/calls/",
        GlobalCallConsumer.as_asgi(),
        name="global-calls-websocket",
    ),
]

"""URL routes for SkillSwap connections API."""

from django.urls import path

from .views import (
    AcceptConnectionView,
    CancelConnectionView,
    ConnectionListCreateView,
    IncomingConnectionsView,
    OutgoingConnectionsView,
    RejectConnectionView,
)

urlpatterns = [
    path("", ConnectionListCreateView.as_view(), name="connections-list-create"),
    path("incoming/", IncomingConnectionsView.as_view(), name="connections-incoming"),
    path("outgoing/", OutgoingConnectionsView.as_view(), name="connections-outgoing"),
    path("<uuid:pk>/accept/", AcceptConnectionView.as_view(), name="connections-accept"),
    path("<uuid:pk>/reject/", RejectConnectionView.as_view(), name="connections-reject"),
    path("<uuid:pk>/cancel/", CancelConnectionView.as_view(), name="connections-cancel"),
]

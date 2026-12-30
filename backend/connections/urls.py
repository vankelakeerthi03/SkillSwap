"""URL routes for SkillSwap connections API."""

from django.urls import path

from .views import (
    AcceptConnectionView,
    CancelConnectionView,
    ConnectionListCreateView,
    IncomingConnectionsView,
    OutgoingConnectionsView,
    RemoveConnectionView,
    BlockedUsersView,
    UnblockUserView,
    RejectConnectionView,
)

urlpatterns = [
    path("", ConnectionListCreateView.as_view(), name="connections-list-create"),
    path("incoming/", IncomingConnectionsView.as_view(), name="connections-incoming"),
    path("outgoing/", OutgoingConnectionsView.as_view(), name="connections-outgoing"),
    path("blocks/", BlockedUsersView.as_view(), name="connections-blocks"),
    path("blocks/<uuid:user_id>/", UnblockUserView.as_view(), name="connections-unblock"),
    path("<uuid:pk>/", RemoveConnectionView.as_view(), name="connections-remove"),
    path("<uuid:pk>/accept/", AcceptConnectionView.as_view(), name="connections-accept"),
    path("<uuid:pk>/reject/", RejectConnectionView.as_view(), name="connections-reject"),
    path("<uuid:pk>/cancel/", CancelConnectionView.as_view(), name="connections-cancel"),
]

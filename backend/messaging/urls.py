from django.urls import path

from .views import (
    ConversationListView,
    ConversationByConnectionView,
    ConversationMessagesView,
    DeleteMessageView,
)


urlpatterns = [
    path("messages/<uuid:message_id>/", DeleteMessageView.as_view(), name="message-delete"),
    path("conversations/", ConversationListView.as_view(), name="conversation-list"),
    path(
        "conversations/by-connection/<uuid:connection_id>/",
        ConversationByConnectionView.as_view(),
        name="conversation-by-connection",
    ),
    path(
        "conversations/<uuid:conversation_id>/messages/",
        ConversationMessagesView.as_view(),
        name="conversation-messages",
    ),
]

from django.urls import path

from .views import (
    LearningRoomJoinLeaveView,
    LearningRoomListCreateView,
    LearningRoomMembersView,
    LearningRoomMessagesView,
    LearningRoomVideoTokenView,
)

urlpatterns = [
    path("", LearningRoomListCreateView.as_view(), name="learning-room-list-create"),
    path("<uuid:pk>/members/", LearningRoomMembersView.as_view(), name="learning-room-members"),
    path("<uuid:pk>/messages/", LearningRoomMessagesView.as_view(), name="learning-room-messages"),
    path("<uuid:pk>/video-token/", LearningRoomVideoTokenView.as_view(), name="learning-room-video-token"),
    path("<uuid:pk>/<str:action>/", LearningRoomJoinLeaveView.as_view(), name="learning-room-action"),
]

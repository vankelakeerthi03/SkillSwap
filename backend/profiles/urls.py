"""URL routes for SkillSwap profiles and mentor discovery."""

from django.urls import path

from .views import (
    AllProfilesView,
    DashboardSummaryView,
    ExploreMentorsView,
    ExploreMembersView,
    MyProfileCompletionView,
    MyProfileView,
    PublicProfileDetailView,
)

urlpatterns = [
    path("directory/", AllProfilesView.as_view(), name="profiles-directory"),
    path("me/", MyProfileView.as_view(), name="profiles-me"),
    path("me/completion/", MyProfileCompletionView.as_view(), name="profiles-me-completion"),
    path("dashboard-summary/", DashboardSummaryView.as_view(), name="profiles-dashboard-summary"),
    path("explore-mentors/", ExploreMentorsView.as_view(), name="profiles-explore-mentors"),
    path("explore-members/", ExploreMembersView.as_view(), name="profiles-explore-members"),
    path("mentors/<uuid:pk>/", PublicProfileDetailView.as_view(), name="profiles-mentor-detail"),
    path("<uuid:pk>/", PublicProfileDetailView.as_view(), name="profiles-detail"),
]

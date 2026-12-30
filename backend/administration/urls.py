from django.urls import path

from .views import (
    AdminAnalyticsView,
    AdminDashboardView,
    AdminUsersView,
    AdminUserVisibilityView,
)

urlpatterns = [
    path("dashboard/", AdminDashboardView.as_view(), name="admin-dashboard"),
    path("analytics/", AdminAnalyticsView.as_view(), name="admin-analytics"),
    path("users/", AdminUsersView.as_view(), name="admin-users"),
    path(
        "users/<uuid:user_id>/visibility/",
        AdminUserVisibilityView.as_view(),
        name="admin-user-visibility",
    ),
]

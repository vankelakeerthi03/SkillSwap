"""Root URL configuration for SkillSwap."""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from accounts.views import HealthCheckView, PublicStatsView

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/health/", HealthCheckView.as_view(), name="api-health"),
    path("api/stats/public/", PublicStatsView.as_view(), name="api-public-stats"),
    path("api/auth/", include("accounts.urls")),
    path("api/profiles/", include("profiles.urls")),
    path("api/skills/", include("skills.urls")),
    path("api/connections/", include("connections.urls")),
    path("api/matching/", include("matching.urls")),
    path("api/messaging/", include("messaging.urls")),
    path("api/bookings/", include("bookings.urls")),
    path("api/learning-rooms/", include("learning_rooms.urls")),
    path("api/reviews/", include("reviews.urls")),
    path("api/ai/", include("ai_assistant.urls")),
    path("api/notifications/", include("notifications.urls")),
    path("api/administration/", include("administration.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

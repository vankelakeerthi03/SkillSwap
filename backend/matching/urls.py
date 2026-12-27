"""URL routes for Smart Matching."""

from django.urls import path

from .views import SmartRecommendationsView

urlpatterns = [
    path("recommendations/", SmartRecommendationsView.as_view(), name="smart-recommendations"),
]

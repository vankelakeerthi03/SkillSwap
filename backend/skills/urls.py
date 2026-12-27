"""URL routes for SkillSwap skills API."""

from django.urls import path

from .views import (
    ExploreSkillsView,
    SkillCategoryListView,
    SkillDetailsView,
    UserSkillDetailView,
    UserSkillListCreateView,
)

urlpatterns = [
    path("categories/", SkillCategoryListView.as_view(), name="skills-categories"),
    path("explore/", ExploreSkillsView.as_view(), name="skills-explore"),
    path("details/", SkillDetailsView.as_view(), name="skills-details-query"),
    path("", UserSkillListCreateView.as_view(), name="skills-list-create"),
    path("<uuid:pk>/", UserSkillDetailView.as_view(), name="skills-detail"),
    path("<str:skill_ref>/details/", SkillDetailsView.as_view(), name="skills-details"),
]

"""API views for SkillCategory listing, UserSkill CRUD, and live skill exploration."""

import uuid

from django.db.models import Count, Q
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User

from .models import SkillCategory, UserSkill
from .serializers import SkillCategorySerializer, UserSkillSerializer


class IsOwner(permissions.BasePermission):
    """Object-level permission restricting mutations strictly to the owning user."""

    def has_object_permission(self, request, view, obj):
        return obj.user_id == request.user.id


class SkillCategoryListView(generics.ListAPIView):
    """Return all 19 seeded skill categories annotated with live DB counts."""

    permission_classes = [permissions.AllowAny]
    serializer_class = SkillCategorySerializer
    pagination_class = None

    def get_queryset(self):
        active_public = Q(
            user_skills__user__is_active=True,
            user_skills__user__is_suspended=False,
            user_skills__user__is_hidden_by_admin=False,
        )
        return SkillCategory.objects.annotate(
            mentor_count=Count(
                "user_skills__user",
                filter=active_public & Q(user_skills__skill_type=UserSkill.SkillType.TEACH),
                distinct=True,
            ),
            learner_count=Count(
                "user_skills__user",
                filter=active_public & Q(user_skills__skill_type=UserSkill.SkillType.LEARN),
                distinct=True,
            ),
            skill_count=Count(
                "user_skills__normalized_name",
                filter=active_public,
                distinct=True,
            ),
        ).order_by("display_order", "name")


class UserSkillListCreateView(generics.ListCreateAPIView):
    """List or create skills belonging to the authenticated user."""

    permission_classes = [permissions.IsAuthenticated]
    serializer_class = UserSkillSerializer
    pagination_class = None

    def get_queryset(self):
        qs = (
            UserSkill.objects.select_related("category")
            .filter(user=self.request.user)
            .order_by("-created_at")
        )
        skill_type = self.request.query_params.get("skill_type")
        if skill_type in (UserSkill.SkillType.TEACH, UserSkill.SkillType.LEARN):
            qs = qs.filter(skill_type=skill_type)
        category = self.request.query_params.get("category")
        if category:
            qs = qs.filter(category__slug=category)
        return qs

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class UserSkillDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Retrieve, update, or delete an owned UserSkill."""

    permission_classes = [permissions.IsAuthenticated, IsOwner]
    serializer_class = UserSkillSerializer

    def get_queryset(self):
        return UserSkill.objects.select_related("category").filter(user=self.request.user)


class ExploreSkillsView(APIView):
    """
    Searchable, paginated exploration of real skills listed by active SkillSwap members.
    Every count is aggregated straight from PostgreSQL.
    """

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        search = (request.query_params.get("search") or "").strip().lower()
        category_slug = (request.query_params.get("category") or "").strip()
        sort_by = (request.query_params.get("sort") or "popular").strip()

        qs = UserSkill.objects.select_related("category", "user").filter(
            user__is_active=True,
            user__is_suspended=False,
            user__is_hidden_by_admin=False,
        )
        if category_slug:
            qs = qs.filter(category__slug=category_slug)
        if search:
            qs = qs.filter(
                Q(normalized_name__icontains=search)
                | Q(category__name__icontains=search)
                | Q(description__icontains=search)
            )

        grouped = qs.values(
            "normalized_name",
            "category__id",
            "category__name",
            "category__slug",
            "category__icon",
        ).annotate(
            mentor_count=Count(
                "user",
                filter=Q(skill_type=UserSkill.SkillType.TEACH),
                distinct=True,
            ),
            learner_count=Count(
                "user",
                filter=Q(skill_type=UserSkill.SkillType.LEARN),
                distinct=True,
            ),
            total_members=Count("user", distinct=True),
        )

        if sort_by == "mentors":
            grouped = grouped.order_by("-mentor_count", "-total_members", "normalized_name")
        elif sort_by == "learners":
            grouped = grouped.order_by("-learner_count", "-total_members", "normalized_name")
        elif sort_by == "name":
            grouped = grouped.order_by("normalized_name")
        else:
            grouped = grouped.order_by("-total_members", "-mentor_count", "normalized_name")

        # Paginate manually cleanly for aggregated values()
        page_size = min(max(int(request.query_params.get("page_size", 18)), 1), 60)
        page = max(int(request.query_params.get("page", 1)), 1)
        total = grouped.count()
        offset = (page - 1) * page_size
        rows = list(grouped[offset : offset + page_size])

        # Lookup representative display casing & description
        results = []
        for row in rows:
            sample = (
                UserSkill.objects.filter(
                    normalized_name=row["normalized_name"],
                    category_id=row["category__id"],
                )
                .order_by("-created_at")
                .first()
            )
            results.append(
                {
                    "id": str(sample.id) if sample else row["normalized_name"],
                    "name": sample.name if sample else row["normalized_name"].title(),
                    "normalized_name": row["normalized_name"],
                    "description": (sample.description if sample and sample.description else ""),
                    "category": {
                        "id": str(row["category__id"]),
                        "name": row["category__name"],
                        "slug": row["category__slug"],
                        "icon": row["category__icon"],
                    },
                    "mentor_count": row["mentor_count"],
                    "learner_count": row["learner_count"],
                    "total_members": row["total_members"],
                }
            )

        return Response(
            {
                "count": total,
                "page": page,
                "page_size": page_size,
                "results": results,
            }
        )


def _serialize_person_card(user: User, skill: UserSkill, request):
    profile = getattr(user, "profile", None)
    avatar_url = None
    if user.profile_picture:
        avatar_url = request.build_absolute_uri(user.profile_picture.url)

    return {
        "user_id": str(user.id),
        "full_name": user.full_name,
        "profile_picture_url": avatar_url,
        "is_email_verified": user.is_email_verified,
        "headline": profile.headline if profile else "",
        "languages": profile.languages if profile else [],
        "availability": profile.availability if profile else [],
        "proficiency_level": skill.proficiency_level,
        "experience_duration": skill.experience_duration,
        "description": skill.description,
        "learning_goal": skill.learning_goal,
    }


class SkillDetailsView(APIView):
    """
    Returns full live details for a skill (accepting a UserSkill UUID or ?name=<skill_name>),
    including eligible public mentors and interested learners respecting privacy toggles.
    """

    permission_classes = [permissions.AllowAny]

    def get(self, request, skill_ref=None):
        proficiency = (request.query_params.get("proficiency") or "").strip().upper()
        language = (request.query_params.get("language") or "").strip().lower()
        name_param = (request.query_params.get("name") or "").strip().lower()

        target_skill = None
        if skill_ref:
            try:
                uuid.UUID(str(skill_ref))
                target_skill = (
                    UserSkill.objects.select_related("category")
                    .filter(id=skill_ref)
                    .first()
                )
            except ValueError:
                name_param = str(skill_ref).strip().lower()

        if not target_skill and name_param:
            target_skill = (
                UserSkill.objects.select_related("category")
                .filter(normalized_name=name_param)
                .first()
            )

        if not target_skill:
            return Response(
                {"detail": "Skill not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        normalized = target_skill.normalized_name
        base_qs = (
            UserSkill.objects.select_related("user", "user__profile", "category")
            .filter(
                normalized_name=normalized,
                user__is_active=True,
                user__is_suspended=False,
                user__profile__is_public=True,
                user__is_hidden_by_admin=False,
            )
        )
        if proficiency in ("BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"):
            base_qs = base_qs.filter(proficiency_level=proficiency)

        teach_entries = []
        learn_entries = []
        for entry in base_qs:
            profile = getattr(entry.user, "profile", None)
            if language:
                langs = [l.lower() for l in (profile.languages if profile else [])]
                if not any(language in l for l in langs):
                    continue
            if entry.skill_type == UserSkill.SkillType.TEACH:
                teach_entries.append(_serialize_person_card(entry.user, entry, request))
            elif profile is None or profile.show_learning_interests:
                learn_entries.append(_serialize_person_card(entry.user, entry, request))

        return Response(
            {
                "id": str(target_skill.id),
                "name": target_skill.name,
                "normalized_name": normalized,
                "description": target_skill.description or target_skill.category.description,
                "category": {
                    "id": str(target_skill.category.id),
                    "name": target_skill.category.name,
                    "slug": target_skill.category.slug,
                    "description": target_skill.category.description,
                    "icon": target_skill.category.icon,
                },
                "mentor_count": len(teach_entries),
                "learner_count": len(learn_entries),
                "mentors": teach_entries,
                "learners": learn_entries,
            }
        )

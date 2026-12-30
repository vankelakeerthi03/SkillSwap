"""API views for user profiles, mentor discovery, and authenticated dashboard summary."""

from django.db.models import Q
from rest_framework import generics, pagination, permissions, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from connections.models import Connection
from skills.models import UserSkill

from .models import UserProfile
from .serializers import ProfilePrivateSerializer, PublicProfileSerializer


class MentorPagination(pagination.PageNumberPagination):
    page_size = 12
    page_size_query_param = "page_size"
    max_page_size = 48


def _get_or_create_profile(user: User) -> UserProfile:
    profile, _ = UserProfile.objects.select_related("user").get_or_create(user=user)
    return profile


def _build_connection_map(current_user: User, target_user_ids: list) -> dict:
    """Batch-fetch connection states to avoid N+1 queries."""
    if not current_user or not current_user.is_authenticated or not target_user_ids:
        return {}
    conns = Connection.objects.filter(
        Q(requester=current_user, receiver_id__in=target_user_ids)
        | Q(receiver=current_user, requester_id__in=target_user_ids)
    ).exclude(status__in=[Connection.Status.CANCELLED, Connection.Status.REJECTED])

    result = {}
    for c in conns:
        other_id = c.receiver_id if c.requester_id == current_user.id else c.requester_id
        direction = "OUTGOING" if c.requester_id == current_user.id else "INCOMING"
        result[other_id] = {
            "id": str(c.id),
            "status": c.status,
            "direction": direction,
        }
    return result


class MyProfileView(APIView):
    """GET or PATCH the authenticated user's own profile (supports avatar upload)."""

    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        profile = _get_or_create_profile(request.user)
        return Response(ProfilePrivateSerializer(profile, context={"request": request}).data)

    def patch(self, request):
        profile = _get_or_create_profile(request.user)
        serializer = ProfilePrivateSerializer(
            profile,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class MyProfileCompletionView(APIView):
    """Returns exact real completion stats for the authenticated user's profile."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        profile = _get_or_create_profile(request.user)
        return Response(profile.calculate_completion())


class PublicProfileDetailView(APIView):
    """
    Privacy-safe public profile view accepting either UserProfile UUID or User UUID.
    Private profiles are hidden from non-owners.
    """

    permission_classes = [permissions.AllowAny]

    def get(self, request, pk):
        profile = (
            UserProfile.objects.select_related("user")
            .prefetch_related("user__skills__category")
            .filter(Q(id=pk) | Q(user_id=pk))
            .filter(
                user__is_active=True,
                user__is_suspended=False,
                user__is_hidden_by_admin=False,
            )
            .first()
        )
        if not profile:
            return Response({"detail": "Profile not found."}, status=status.HTTP_404_NOT_FOUND)

        is_owner = request.user.is_authenticated and profile.user_id == request.user.id
        if profile.user.is_hidden_by_admin and not is_owner:
            return Response({"detail": "Profile not found."}, status=status.HTTP_404_NOT_FOUND)
        if not profile.is_public and not is_owner:
            return Response(
                {"detail": "This profile is private."},
                status=status.HTTP_403_FORBIDDEN,
            )

        conn_map = _build_connection_map(request.user, [profile.user_id])
        serializer = PublicProfileSerializer(
            profile,
            context={"request": request, "connection_map": conn_map},
        )
        return Response(serializer.data)


class ExploreMentorsView(generics.ListAPIView):
    """
    Paginated directory of active, public mentors who have at least one TEACH skill.
    Supports debounced search and filters including optional voluntary gender preference.
    """

    permission_classes = [permissions.AllowAny]
    serializer_class = PublicProfileSerializer
    pagination_class = MentorPagination

    def get_queryset(self):
        params = self.request.query_params
        qs = (
            UserProfile.objects.select_related("user")
            .prefetch_related("user__skills__category")
            .filter(
                is_public=True,
                user__is_active=True,
                user__is_suspended=False,
                user__is_hidden_by_admin=False,
                user__skills__skill_type=UserSkill.SkillType.TEACH,
            )
        )

        if self.request.user.is_authenticated:
            qs = qs.exclude(user=self.request.user)

        search = (params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(user__full_name__icontains=search)
                | Q(headline__icontains=search)
                | Q(bio__icontains=search)
                | Q(user__skills__name__icontains=search, user__skills__skill_type=UserSkill.SkillType.TEACH)
            )

        skill = (params.get("skill") or "").strip().lower()
        if skill:
            qs = qs.filter(
                user__skills__normalized_name__icontains=skill,
                user__skills__skill_type=UserSkill.SkillType.TEACH,
            )

        category = (params.get("category") or "").strip()
        if category:
            qs = qs.filter(
                user__skills__category__slug=category,
                user__skills__skill_type=UserSkill.SkillType.TEACH,
            )

        proficiency = (params.get("proficiency") or "").strip().upper()
        if proficiency in ("BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"):
            qs = qs.filter(
                user__skills__proficiency_level=proficiency,
                user__skills__skill_type=UserSkill.SkillType.TEACH,
            )

        experience_level = (params.get("experience_level") or "").strip().upper()
        if experience_level in ("BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"):
            qs = qs.filter(experience_level=experience_level)

        gender_pref = (params.get("gender_preference") or "").strip().upper()
        if gender_pref in ("FEMALE", "MALE"):
            # Strictly voluntary & opt-in for matching privacy
            qs = qs.filter(
                user__gender=gender_pref,
                show_gender_for_matching=True,
            )

        language = (params.get("language") or "").strip().lower()
        availability = (params.get("availability") or "").strip().lower()

        qs = qs.distinct().order_by("-user__is_email_verified", "-updated_at")

        if language or availability:
            matched_ids = []
            for p in qs:
                if language:
                    langs = [str(l).lower() for l in (p.languages or [])]
                    if not any(language in l for l in langs):
                        continue
                if availability:
                    slots = [str(a).lower() for a in (p.availability or [])]
                    if not any(availability in s for s in slots):
                        continue
                matched_ids.append(p.id)
            qs = qs.filter(id__in=matched_ids)

        return qs

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        items = list(page) if page is not None else list(queryset)
        conn_map = _build_connection_map(request.user, [p.user_id for p in items])
        serializer = self.get_serializer(
            items,
            many=True,
            context={**self.get_serializer_context(), "connection_map": conn_map},
        )
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)


class AllProfilesView(generics.ListAPIView):
    """Paginated directory of all active, public SkillSwap profiles."""

    permission_classes = [permissions.AllowAny]
    serializer_class = PublicProfileSerializer
    pagination_class = MentorPagination

    def get_queryset(self):
        qs = (
            UserProfile.objects.select_related("user")
            .prefetch_related("user__skills__category")
            .filter(
                is_public=True,
                user__is_active=True,
                user__is_suspended=False,
                user__is_hidden_by_admin=False,
            )
        )

        if self.request.user.is_authenticated:
            qs = qs.exclude(user=self.request.user)

        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(user__full_name__icontains=search)
                | Q(headline__icontains=search)
                | Q(bio__icontains=search)
            )

        return qs.distinct().order_by("-user__is_email_verified", "-updated_at")

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        items = list(page) if page is not None else list(queryset)
        conn_map = _build_connection_map(request.user, [p.user_id for p in items])
        serializer = self.get_serializer(
            items,
            many=True,
            context={**self.get_serializer_context(), "connection_map": conn_map},
        )
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)


class ExploreMembersView(generics.ListAPIView):
    """
    Paginated directory of active, public members who have at least one LEARN skill.
    Supports debounced search and filters including optional voluntary gender preference.
    """

    permission_classes = [permissions.AllowAny]
    serializer_class = PublicProfileSerializer
    pagination_class = MentorPagination

    def get_queryset(self):
        params = self.request.query_params
        qs = (
            UserProfile.objects.select_related("user")
            .prefetch_related("user__skills__category")
            .filter(
                is_public=True,
                show_learning_interests=True,
                user__is_active=True,
                user__is_suspended=False,
                user__is_hidden_by_admin=False,
                user__skills__skill_type=UserSkill.SkillType.LEARN,
            )
        )

        if self.request.user.is_authenticated:
            qs = qs.exclude(user=self.request.user)

        search = (params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(user__full_name__icontains=search)
                | Q(headline__icontains=search)
                | Q(bio__icontains=search)
                | Q(user__skills__name__icontains=search, user__skills__skill_type=UserSkill.SkillType.LEARN)
            )

        skill = (params.get("skill") or "").strip().lower()
        if skill:
            qs = qs.filter(
                user__skills__normalized_name__icontains=skill,
                user__skills__skill_type=UserSkill.SkillType.LEARN,
            )

        category = (params.get("category") or "").strip()
        if category:
            qs = qs.filter(
                user__skills__category__slug=category,
                user__skills__skill_type=UserSkill.SkillType.LEARN,
            )

        proficiency = (params.get("proficiency") or "").strip().upper()
        if proficiency in ("BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"):
            qs = qs.filter(
                user__skills__proficiency_level=proficiency,
                user__skills__skill_type=UserSkill.SkillType.LEARN,
            )

        experience_level = (params.get("experience_level") or "").strip().upper()
        if experience_level in ("BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"):
            qs = qs.filter(experience_level=experience_level)

        language = (params.get("language") or "").strip().lower()
        availability = (params.get("availability") or "").strip().lower()

        qs = qs.distinct().order_by("-user__is_email_verified", "-updated_at")

        if language or availability:
            matched_ids = []
            for p in qs:
                if language:
                    langs = [str(l).lower() for l in (p.languages or [])]
                    if not any(language in l for l in langs):
                        continue
                if availability:
                    slots = [str(a).lower() for a in (p.availability or [])]
                    if not any(availability in s for s in slots):
                        continue
                matched_ids.append(p.id)
            qs = qs.filter(id__in=matched_ids)

        return qs

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        items = list(page) if page is not None else list(queryset)
        conn_map = _build_connection_map(request.user, [p.user_id for p in items])
        serializer = self.get_serializer(
            items,
            many=True,
            context={**self.get_serializer_context(), "connection_map": conn_map},
        )
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)


class DashboardSummaryView(APIView):
    """Real live summary powering the authenticated Phase 2 Dashboard."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        profile = _get_or_create_profile(user)
        user_skills = list(user.skills.select_related("category").all())
        teach_skills = [s for s in user_skills if s.skill_type == UserSkill.SkillType.TEACH]
        learn_skills = [s for s in user_skills if s.skill_type == UserSkill.SkillType.LEARN]

        accepted_count = Connection.objects.filter(
            Q(requester=user) | Q(receiver=user),
            status=Connection.Status.ACCEPTED,
        ).count()
        incoming_count = Connection.objects.filter(
            receiver=user, status=Connection.Status.PENDING
        ).count()
        outgoing_count = Connection.objects.filter(
            requester=user, status=Connection.Status.PENDING
        ).count()

        # Suggest real mentors who teach skills matching what this user wants to learn
        learn_names = [s.normalized_name for s in learn_skills]
        suggested_qs = (
            UserProfile.objects.select_related("user")
            .prefetch_related("user__skills__category")
            .filter(
                is_public=True,
                user__is_active=True,
                user__is_suspended=False,
                user__is_hidden_by_admin=False,
                user__skills__skill_type=UserSkill.SkillType.TEACH,
            )
            .exclude(user=user)
        )
        if learn_names:
            prioritized = suggested_qs.filter(
                user__skills__normalized_name__in=learn_names,
                user__skills__skill_type=UserSkill.SkillType.TEACH,
            ).distinct()[:4]
            suggested_list = list(prioritized)
        else:
            suggested_list = []

        if not suggested_list:
            suggested_list = list(suggested_qs.distinct().order_by("-updated_at")[:4])

        conn_map = _build_connection_map(user, [p.user_id for p in suggested_list])
        return Response(
            {
                "completion": profile.calculate_completion(user_skills),
                "teach_skills_count": len(teach_skills),
                "learn_skills_count": len(learn_skills),
                "accepted_connections_count": accepted_count,
                "incoming_requests_count": incoming_count,
                "outgoing_requests_count": outgoing_count,
                "suggested_mentors": PublicProfileSerializer(
                    suggested_list,
                    many=True,
                    context={"request": request, "connection_map": conn_map},
                ).data,
            }
        )

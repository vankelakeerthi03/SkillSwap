"""Smart matching recommendations for SkillSwap members."""

from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from connections.models import Connection
from profiles.models import UserProfile
from skills.models import UserSkill


class SmartRecommendationsView(APIView):
    """Recommend public mentors using skill, language and availability compatibility."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        own_skills = list(user.skills.select_related("category").all())

        learn_skills = [
            skill for skill in own_skills
            if skill.skill_type == UserSkill.SkillType.LEARN
        ]
        teach_skills = [
            skill for skill in own_skills
            if skill.skill_type == UserSkill.SkillType.TEACH
        ]

        if not learn_skills:
            return Response({
                "count": 0,
                "results": [],
                "message": "Add at least one skill you want to learn to receive smart recommendations.",
            })

        profiles = (
            UserProfile.objects
            .filter(
                is_public=True,
                user__is_active=True,
                user__is_suspended=False,
                user__is_hidden_by_admin=False,
                user__skills__skill_type=UserSkill.SkillType.TEACH,
            )
            .exclude(user=user)
            .select_related("user")
            .prefetch_related("user__skills__category")
            .distinct()
        )

        own_languages = {
            str(value).strip().lower()
            for value in (UserProfile.objects.filter(user=user).values_list("languages", flat=True).first() or [])
        }
        own_availability = {
            str(value).strip().lower()
            for value in (UserProfile.objects.filter(user=user).values_list("availability", flat=True).first() or [])
        }

        active_connections = Connection.objects.filter(
            status__in=[Connection.Status.PENDING, Connection.Status.ACCEPTED]
        ).filter(
            requester=user
        ) | Connection.objects.filter(
            status__in=[Connection.Status.PENDING, Connection.Status.ACCEPTED],
            receiver=user,
        )

        connection_map = {}
        for connection in active_connections:
            other_user = (
                connection.receiver if connection.requester_id == user.id
                else connection.requester
            )
            connection_map[str(other_user.id)] = (
                "connected" if connection.status == Connection.Status.ACCEPTED
                else "request_sent" if connection.requester_id == user.id
                else "request_received"
            )

        recommendations = []

        for profile in profiles:
            candidate_skills = list(profile.user.skills.select_related("category").all())
            candidate_teach = [
                skill for skill in candidate_skills
                if skill.skill_type == UserSkill.SkillType.TEACH
            ]
            candidate_learn = [
                skill for skill in candidate_skills
                if skill.skill_type == UserSkill.SkillType.LEARN
            ]

            matched_skills = []
            best_skill_score = 0

            for wanted in learn_skills:
                for offered in candidate_teach:
                    if wanted.normalized_name == offered.normalized_name:
                        proficiency_scores = {
                            "BEGINNER": 5,
                            "INTERMEDIATE": 10,
                            "ADVANCED": 13,
                            "EXPERT": 15,
                        }
                        skill_score = 55 + proficiency_scores.get(
                            offered.proficiency_level, 5
                        )
                        best_skill_score = max(best_skill_score, skill_score)
                        matched_skills.append({
                            "name": offered.name,
                            "proficiency_level": offered.proficiency_level,
                            "learning_goal": wanted.learning_goal,
                        })

            if not matched_skills:
                continue

            reasons = ["Teaches a skill you want to learn"]

            candidate_languages = {
                str(value).strip().lower()
                for value in (profile.languages or [])
            }
            language_match = bool(own_languages & candidate_languages)
            availability_match = bool(
                own_availability
                & {
                    str(value).strip().lower()
                    for value in (profile.availability or [])
                }
            )

            score = best_skill_score
            if language_match:
                score += 10
                reasons.append("Shares a language with you")
            if availability_match:
                score += 10
                reasons.append("Has matching availability")

            mutual_skills = []
            if profile.show_learning_interests:
                candidate_learn_names = {
                    skill.normalized_name for skill in candidate_learn
                }
                for skill in teach_skills:
                    if skill.normalized_name in candidate_learn_names:
                        mutual_skills.append(skill.name)

                if mutual_skills:
                    score += 10
                    reasons.append("Offers a mutual skill exchange")

            score = min(score, 100)

            recommendations.append({
                "user_id": str(profile.user_id),
                "full_name": profile.user.full_name,
                "profile_picture_url": (
                    request.build_absolute_uri(profile.user.profile_picture.url)
                    if profile.user.profile_picture else None
                ),
                "headline": profile.headline,
                "location": profile.location if profile.show_location else "",
                "languages": profile.languages or [],
                "availability": profile.availability or [],
                "experience_level": profile.experience_level,
                "preferred_learning_style": profile.preferred_learning_style,
                "preferred_session_duration": profile.preferred_session_duration,
                "match_percentage": score,
                "match_reasons": reasons,
                "matched_skills": matched_skills,
                "mutual_exchange_skills": mutual_skills,
                "connection_status": connection_map.get(str(profile.user_id)),
            })

        recommendations.sort(
            key=lambda item: (
                item["match_percentage"],
                len(item["matched_skills"]),
            ),
            reverse=True,
        )

        try:
            limit = max(1, min(int(request.query_params.get("limit", 10)), 50))
        except (TypeError, ValueError):
            limit = 10

        return Response({
            "count": len(recommendations),
            "results": recommendations[:limit],
        })

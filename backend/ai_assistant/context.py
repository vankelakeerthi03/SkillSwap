import json

from django.db.models import Q
from django.utils import timezone

from profiles.models import UserProfile
from skills.models import UserSkill
from bookings.models import AvailabilitySlot, Booking
from learning_rooms.models import LearningRoom, RoomMember


def build_skillshare_context(user):
    """
    Build privacy-filtered SkillSwap context for the authenticated user.
    Never include credentials, email addresses, DOB or private messages.
    """

    now = timezone.now()

    # Public mentors: only public profiles and active, non-suspended accounts.
    mentors = (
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
        .distinct()[:20]
    )

    mentor_data = []
    for profile in mentors:
        skills = profile.user.skills.filter(
            skill_type=UserSkill.SkillType.TEACH
        ).select_related("category")

        mentor_data.append({
            "name": profile.user.full_name,
            "headline": profile.headline,
            "bio": profile.bio[:400],
            "location": profile.location if profile.show_location else None,
            "languages": profile.languages,
            "experience_level": profile.experience_level,
            "teaching_skills": [
                {
                    "name": skill.name,
                    "category": skill.category.name,
                    "proficiency": skill.proficiency_level,
                    "experience": skill.experience_duration,
                }
                for skill in skills[:10]
            ],
        })

    # Public members: honor learning-interest privacy.
    members = (
        UserProfile.objects
        .filter(
            is_public=True,
            show_learning_interests=True,
            user__is_active=True,
            user__is_suspended=False,
            user__is_hidden_by_admin=False,
            user__skills__skill_type=UserSkill.SkillType.LEARN,
        )
        .exclude(user=user)
        .select_related("user")
        .prefetch_related("user__skills__category")
        .distinct()[:20]
    )

    member_data = []
    for profile in members:
        skills = profile.user.skills.filter(
            skill_type=UserSkill.SkillType.LEARN
        ).select_related("category")

        member_data.append({
            "name": profile.user.full_name,
            "headline": profile.headline,
            "learning_skills": [
                {
                    "name": skill.name,
                    "category": skill.category.name,
                    "proficiency": skill.proficiency_level,
                }
                for skill in skills[:10]
            ],
        })

    # Current user's own profile and skills.
    own_profile = UserProfile.objects.filter(user=user).first()
    own_skills = list(
        user.skills.select_related("category").values(
            "name", "skill_type", "proficiency_level",
            "experience_duration", "learning_goal",
            "category__name",
        )[:30]
    )

    own_profile_data = None
    if own_profile:
        own_profile_data = {
            "headline": own_profile.headline,
            "bio": own_profile.bio[:500],
            "learning_goals": own_profile.learning_goals,
            "experience_level": own_profile.experience_level,
            "preferred_learning_style": own_profile.preferred_learning_style,
            "preferred_session_duration": own_profile.preferred_session_duration,
        }

    # Only bookings where the authenticated user is the learner or mentor.
    bookings = (
        Booking.objects
        .filter(Q(learner=user) | Q(slot__mentor=user))
        .select_related("learner", "slot__mentor", "skill")
        .order_by("-created_at")[:15]
    )

    booking_data = [
        {
            "skill": booking.skill.name,
            "status": booking.status,
            "learner": booking.learner.full_name,
            "mentor": booking.slot.mentor.full_name,
            "starts_at": booking.slot.starts_at.isoformat(),
            "ends_at": booking.slot.ends_at.isoformat(),
            "my_role": "learner" if booking.learner_id == user.id else "mentor",
        }
        for booking in bookings
    ]

    # Public future availability slots.
    available_slots = (
        AvailabilitySlot.objects
        .filter(
            status=AvailabilitySlot.Status.AVAILABLE,
            starts_at__gte=now,
            mentor__is_active=True,
            mentor__is_suspended=False,
            mentor__is_hidden_by_admin=False,
            mentor__profile__is_public=True,
        )
        .exclude(mentor=user)
        .select_related("mentor")
        .order_by("starts_at")[:20]
    )

    slot_data = [
        {
            "mentor": slot.mentor.full_name,
            "starts_at": slot.starts_at.isoformat(),
            "ends_at": slot.ends_at.isoformat(),
        }
        for slot in available_slots
    ]

    # Only public active rooms and private rooms the user can access.
    rooms = (
        LearningRoom.objects
        .filter(is_active=True)
        .filter(
            Q(visibility=LearningRoom.Visibility.PUBLIC)
            | Q(host=user)
            | Q(members__user=user, members__status=RoomMember.Status.ACTIVE)
        )
        .select_related("host")
        .distinct()
        .order_by("-created_at")[:20]
    )

    room_data = []
    for room in rooms:
        active_member_count = RoomMember.objects.filter(
            room=room,
            status=RoomMember.Status.ACTIVE,
        ).count()

        room_data.append({
            "name": room.name,
            "topic": room.topic,
            "description": room.description[:300],
            "host": room.host.full_name,
            "visibility": room.visibility,
            "active_database_member_count": active_member_count,
            "is_host": room.host_id == user.id,
        })

    context = {
        "current_user": {
            "name": user.full_name,
            "profile": own_profile_data,
            "skills": own_skills,
        },
        "public_mentors": mentor_data,
        "public_learning_members": member_data,
        "my_bookings": booking_data,
        "available_mentor_slots": slot_data,
        "accessible_learning_rooms": room_data,
        "live_call_status": (
            "Not verified. Database room membership does not prove "
            "that a participant is currently connected to LiveKit."
        ),
    }

    return json.dumps(context, ensure_ascii=False, default=str)

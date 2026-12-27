"""UserProfile model extending accounts.User without duplicating auth fields."""

import uuid

from django.conf import settings
from django.db import models


class UserProfile(models.Model):
    """Learning & mentoring profile attached 1:1 with accounts.User."""

    class LearningStyle(models.TextChoices):
        ONE_ON_ONE = "ONE_ON_ONE", "1-on-1 Guided Sessions"
        PROJECT_BASED = "PROJECT_BASED", "Project-Based Learning"
        HANDS_ON = "HANDS_ON", "Hands-On Practice"
        THEORY_FIRST = "THEORY_FIRST", "Concept & Theory First"
        FLEXIBLE = "FLEXIBLE", "Flexible"

    class ExperienceLevel(models.TextChoices):
        BEGINNER = "BEGINNER", "Beginner"
        INTERMEDIATE = "INTERMEDIATE", "Intermediate"
        ADVANCED = "ADVANCED", "Advanced"
        EXPERT = "EXPERT", "Expert"

    DURATION_CHOICES = [
        (30, "30 minutes"),
        (45, "45 minutes"),
        (60, "60 minutes"),
        (90, "90 minutes"),
        (120, "120 minutes"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    # Note: profile_picture and gender live on accounts.User to avoid duplication.
    headline = models.CharField(max_length=160, blank=True)
    bio = models.TextField(max_length=1500, blank=True)
    location = models.CharField(max_length=120, blank=True)
    timezone = models.CharField(max_length=64, default="UTC")
    languages = models.JSONField(default=list, blank=True)
    learning_goals = models.TextField(max_length=1000, blank=True)
    teaching_experience = models.TextField(max_length=1000, blank=True)
    preferred_learning_style = models.CharField(
        max_length=24,
        choices=LearningStyle.choices,
        default=LearningStyle.FLEXIBLE,
    )
    preferred_session_duration = models.PositiveSmallIntegerField(
        choices=DURATION_CHOICES,
        default=60,
    )
    availability = models.JSONField(default=list, blank=True)
    experience_level = models.CharField(
        max_length=20,
        choices=ExperienceLevel.choices,
        default=ExperienceLevel.BEGINNER,
        db_index=True,
    )

    # Privacy controls (email & DOB are NEVER exposed publicly regardless of flags)
    is_public = models.BooleanField(default=True, db_index=True)
    show_location = models.BooleanField(default=True)
    show_learning_interests = models.BooleanField(default=True)
    show_gender_for_matching = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "skillswap_user_profiles"
        indexes = [
            models.Index(fields=["is_public", "experience_level"]),
        ]

    def __str__(self):
        return f"Profile of {self.user.full_name}"

    def calculate_completion(self, skills_queryset=None) -> dict:
        """Compute exact profile completion percentage from real DB fields."""
        if skills_queryset is None:
            user_skills = self.user.skills.all()
        else:
            user_skills = skills_queryset

        has_teach_skill = any(s.skill_type == "TEACH" for s in user_skills)
        has_learn_skill = any(s.skill_type == "LEARN" for s in user_skills)

        checks = [
            ("profile_picture", "Profile photo", bool(self.user.profile_picture), 10),
            ("headline", "Headline", bool(self.headline.strip()), 15),
            ("bio", "About Me bio", len(self.bio.strip()) >= 20, 15),
            ("languages", "Languages", bool(self.languages), 10),
            ("timezone", "Time zone", bool(self.timezone.strip()), 5),
            ("availability", "Availability", bool(self.availability), 10),
            ("learning_goals", "Learning goals", bool(self.learning_goals.strip()), 10),
            ("skills", "At least one skill (teach or learn)", has_teach_skill or has_learn_skill, 20),
            ("email_verified", "Verified email", bool(self.user.is_email_verified), 5),
        ]

        total_weight = sum(weight for _, _, _, weight in checks)
        earned = sum(weight for _, _, done, weight in checks if done)
        percentage = round((earned / total_weight) * 100) if total_weight else 0

        completed = [
            {"key": key, "label": label, "weight": weight}
            for key, label, done, weight in checks
            if done
        ]
        missing = [
            {"key": key, "label": label, "weight": weight}
            for key, label, done, weight in checks
            if not done
        ]

        return {
            "percentage": percentage,
            "completed_count": len(completed),
            "total_sections": len(checks),
            "completed_sections": completed,
            "missing_sections": missing,
        }

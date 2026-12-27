"""SkillCategory and UserSkill models for SkillSwap."""

import uuid

from django.conf import settings
from django.db import models
from django.utils.text import slugify


class SkillCategory(models.Model):
    """Curated skill category (19 seeded categories)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=90, unique=True)
    description = models.CharField(max_length=240, blank=True)
    icon = models.CharField(max_length=40, default="sparkles")
    display_order = models.PositiveSmallIntegerField(default=0, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "skillswap_skill_categories"
        ordering = ["display_order", "name"]
        verbose_name_plural = "Skill categories"

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class UserSkill(models.Model):
    """A skill a user can TEACH or wants to LEARN."""

    class SkillType(models.TextChoices):
        TEACH = "TEACH", "Can Teach"
        LEARN = "LEARN", "Want to Learn"

    class Proficiency(models.TextChoices):
        BEGINNER = "BEGINNER", "Beginner"
        INTERMEDIATE = "INTERMEDIATE", "Intermediate"
        ADVANCED = "ADVANCED", "Advanced"
        EXPERT = "EXPERT", "Expert"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="skills",
    )
    category = models.ForeignKey(
        SkillCategory,
        on_delete=models.PROTECT,
        related_name="user_skills",
    )
    name = models.CharField(max_length=100, db_index=True)
    normalized_name = models.CharField(max_length=100, db_index=True, editable=False)
    skill_type = models.CharField(
        max_length=10,
        choices=SkillType.choices,
        db_index=True,
    )
    proficiency_level = models.CharField(
        max_length=20,
        choices=Proficiency.choices,
        default=Proficiency.BEGINNER,
        db_index=True,
    )
    experience_duration = models.CharField(max_length=80, blank=True)
    description = models.TextField(max_length=800, blank=True)
    learning_goal = models.TextField(max_length=600, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "skillswap_user_skills"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "normalized_name", "skill_type"],
                name="unique_user_skill_type",
            ),
        ]
        indexes = [
            models.Index(fields=["skill_type", "category", "proficiency_level"]),
            models.Index(fields=["normalized_name", "skill_type"]),
        ]

    def save(self, *args, **kwargs):
        self.name = " ".join(self.name.strip().split())
        self.normalized_name = self.name.lower()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.user.full_name} — {self.name} ({self.skill_type})"

from django.contrib import admin

from .models import SkillCategory, UserSkill


@admin.register(SkillCategory)
class SkillCategoryAdmin(admin.ModelAdmin):
    list_display = ["display_order", "name", "slug", "icon"]
    search_fields = ["name", "slug"]
    ordering = ["display_order", "name"]


@admin.register(UserSkill)
class UserSkillAdmin(admin.ModelAdmin):
    list_display = ["name", "skill_type", "proficiency_level", "category", "user", "created_at"]
    list_filter = ["skill_type", "proficiency_level", "category"]
    search_fields = ["name", "user__full_name", "user__email"]

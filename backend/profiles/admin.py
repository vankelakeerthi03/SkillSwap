from django.contrib import admin

from .models import UserProfile


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ["user", "headline", "experience_level", "timezone", "is_public", "updated_at"]
    list_filter = ["experience_level", "is_public", "preferred_learning_style"]
    search_fields = ["user__full_name", "user__email", "headline", "location"]
    readonly_fields = ["created_at", "updated_at"]

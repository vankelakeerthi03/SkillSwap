from django.contrib import admin

from .models import LearningRoom, RoomMember, RoomMessage


@admin.register(LearningRoom)
class LearningRoomAdmin(admin.ModelAdmin):
    list_display = ("name", "topic", "host", "visibility", "max_members", "is_active", "created_at")
    list_filter = ("visibility", "is_active", "created_at")
    search_fields = ("name", "topic", "host__email")
    readonly_fields = ("id", "created_at", "updated_at")


@admin.register(RoomMember)
class RoomMemberAdmin(admin.ModelAdmin):
    list_display = ("room", "user", "status", "joined_at", "left_at")
    list_filter = ("status", "joined_at")
    search_fields = ("room__name", "user__email")


@admin.register(RoomMessage)
class RoomMessageAdmin(admin.ModelAdmin):
    list_display = ("room", "sender", "content", "created_at")
    list_filter = ("created_at",)
    search_fields = ("room__name", "sender__email", "content")
    readonly_fields = ("id", "created_at")

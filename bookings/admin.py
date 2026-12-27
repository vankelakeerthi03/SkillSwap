from django.contrib import admin
from .models import AvailabilitySlot, Booking


@admin.register(AvailabilitySlot)
class AvailabilitySlotAdmin(admin.ModelAdmin):
    list_display = ("mentor", "starts_at", "ends_at", "status")
    list_filter = ("status",)
    search_fields = ("mentor__full_name", "mentor__email")


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ("learner", "slot", "skill", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("learner__full_name", "slot__mentor__full_name", "skill__name")

from django.urls import path
from .views import AvailabilitySlotListCreateView, AvailabilitySlotCancelView, BookingListCreateView, BookingActionView

urlpatterns = [
    path("slots/", AvailabilitySlotListCreateView.as_view(), name="booking-slots"),
    path("slots/<uuid:pk>/cancel/", AvailabilitySlotCancelView.as_view(), name="booking-slot-cancel"),
    path("", BookingListCreateView.as_view(), name="booking-list-create"),
    path("<uuid:pk>/<str:action>/", BookingActionView.as_view(), name="booking-action"),
]

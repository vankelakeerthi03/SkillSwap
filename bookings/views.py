from django.db import IntegrityError, transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from connections.models import Connection
from notifications.services import create_notification
from skills.models import UserSkill
from .models import AvailabilitySlot, Booking
from .serializers import AvailabilitySlotSerializer, BookingSerializer


class AvailabilitySlotListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = AvailabilitySlot.objects.filter(
            status=AvailabilitySlot.Status.AVAILABLE,
            starts_at__gt=timezone.now(),
        ).select_related("mentor").order_by("starts_at")

        mentor_id = request.query_params.get("mentor")
        if mentor_id:
            queryset = queryset.filter(mentor_id=mentor_id)

        return Response(AvailabilitySlotSerializer(queryset, many=True).data)

    def post(self, request):
        serializer = AvailabilitySlotSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        starts_at = serializer.validated_data["starts_at"]
        ends_at = serializer.validated_data["ends_at"]

        if starts_at <= timezone.now():
            return Response(
                {"detail": "Availability must be in the future."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        overlapping = AvailabilitySlot.objects.filter(
            mentor=request.user,
            status__in=[
                AvailabilitySlot.Status.AVAILABLE,
                AvailabilitySlot.Status.BOOKED,
            ],
            starts_at__lt=ends_at,
            ends_at__gt=starts_at,
        ).exists()

        if overlapping:
            return Response(
                {"detail": "This time overlaps with an existing availability slot."},
                status=status.HTTP_409_CONFLICT,
            )

        slot = AvailabilitySlot.objects.create(
            mentor=request.user,
            starts_at=starts_at,
            ends_at=ends_at,
        )
        return Response(
            AvailabilitySlotSerializer(slot).data,
            status=status.HTTP_201_CREATED,
        )


class BookingListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = Booking.objects.filter(
            Q(learner=request.user) | Q(slot__mentor=request.user)
        ).select_related("learner", "slot", "slot__mentor", "skill").distinct()
        return Response(BookingSerializer(queryset, many=True).data)

    def post(self, request):
        slot_id = request.data.get("slot")
        skill_id = request.data.get("skill")
        message = str(request.data.get("message", "")).strip()

        if not slot_id or not skill_id:
            return Response(
                {"detail": "Both slot and skill are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if len(message) > 500:
            return Response(
                {"detail": "Message cannot exceed 500 characters."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            with transaction.atomic():
                slot = AvailabilitySlot.objects.select_for_update().filter(
                    pk=slot_id
                ).first()

                if not slot:
                    return Response(
                        {"detail": "Availability slot not found."},
                        status=status.HTTP_404_NOT_FOUND,
                    )

                if slot.mentor_id == request.user.id:
                    return Response(
                        {"detail": "You cannot book your own availability."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                if slot.status != AvailabilitySlot.Status.AVAILABLE or slot.starts_at <= timezone.now():
                    return Response(
                        {"detail": "This slot is no longer available."},
                        status=status.HTTP_409_CONFLICT,
                    )

                connected = Connection.objects.filter(
                    Q(requester=request.user, receiver=slot.mentor)
                    | Q(requester=slot.mentor, receiver=request.user),
                    status=Connection.Status.ACCEPTED,
                ).exists()

                if not connected:
                    return Response(
                        {"detail": "An accepted connection is required to book a session."},
                        status=status.HTTP_403_FORBIDDEN,
                    )

                skill = UserSkill.objects.filter(
                    pk=skill_id,
                    user=slot.mentor,
                    skill_type=UserSkill.SkillType.TEACH,
                ).first()

                if not skill:
                    return Response(
                        {"detail": "Select a skill that this mentor offers to teach."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                booking = Booking.objects.create(
                    slot=slot,
                    learner=request.user,
                    skill=skill,
                    message=message,
                )

        except IntegrityError:
            return Response(
                {"detail": "This slot already has an active booking request."},
                status=status.HTTP_409_CONFLICT,
            )

        booking = Booking.objects.select_related(
            "learner", "slot", "slot__mentor", "skill"
        ).get(pk=booking.pk)

        create_notification(
            recipient=booking.slot.mentor,
            actor=request.user,
            event_type="booking_request",
            title="New Booking Request",
            message=f"{request.user.full_name} requested a {booking.skill.name} session.",
            link="/bookings",
        )

        return Response(
            BookingSerializer(booking).data,
            status=status.HTTP_201_CREATED,
        )


class BookingActionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk, action):
        with transaction.atomic():
            booking = get_object_or_404(
                Booking.objects.select_for_update().select_related("slot"),
                pk=pk,
            )
            slot = AvailabilitySlot.objects.select_for_update().get(pk=booking.slot_id)

            if action in ("accept", "reject"):
                if slot.mentor_id != request.user.id:
                    return Response(
                        {"detail": "Only the mentor can respond to this booking."},
                        status=status.HTTP_403_FORBIDDEN,
                    )

                if booking.status != Booking.Status.PENDING:
                    return Response(
                        {"detail": "This booking has already been processed."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                if action == "accept":
                    if slot.status != AvailabilitySlot.Status.AVAILABLE or slot.starts_at <= timezone.now():
                        return Response(
                            {"detail": "This slot is no longer available."},
                            status=status.HTTP_409_CONFLICT,
                        )
                    booking.status = Booking.Status.ACCEPTED
                    slot.status = AvailabilitySlot.Status.BOOKED
                else:
                    booking.status = Booking.Status.REJECTED
                    slot.status = AvailabilitySlot.Status.AVAILABLE

                booking.mentor_response = str(request.data.get("response", "")).strip()[:500]
                slot.save(update_fields=["status"])
                booking.save(update_fields=["status", "mentor_response", "updated_at"])

            elif action == "cancel":
                if booking.learner_id != request.user.id:
                    return Response(
                        {"detail": "Only the learner can cancel this booking."},
                        status=status.HTTP_403_FORBIDDEN,
                    )

                if booking.status not in (Booking.Status.PENDING, Booking.Status.ACCEPTED):
                    return Response(
                        {"detail": "This booking cannot be cancelled."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                booking.status = Booking.Status.CANCELLED
                if slot.starts_at > timezone.now():
                    slot.status = AvailabilitySlot.Status.AVAILABLE
                    slot.save(update_fields=["status"])
                booking.save(update_fields=["status", "updated_at"])

            elif action == "complete":
                if request.user.id not in (booking.learner_id, slot.mentor_id):
                    return Response(
                        {"detail": "Only the mentor or learner can confirm completion."},
                        status=status.HTTP_403_FORBIDDEN,
                    )

                if booking.status != Booking.Status.ACCEPTED:
                    return Response(
                        {"detail": "Only accepted bookings can be completed."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                if slot.ends_at > timezone.now():
                    return Response(
                        {"detail": "You can confirm completion only after the session ends."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                if request.user.id == slot.mentor_id:
                    booking.mentor_confirmed_completed = True
                else:
                    booking.learner_confirmed_completed = True

                if (
                    booking.mentor_confirmed_completed
                    and booking.learner_confirmed_completed
                ):
                    booking.status = Booking.Status.COMPLETED

                booking.save(update_fields=[
                    "mentor_confirmed_completed",
                    "learner_confirmed_completed",
                    "status",
                    "updated_at",
                ])

            else:
                return Response(
                    {"detail": "Invalid booking action."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        booking = Booking.objects.select_related(
            "learner", "slot", "slot__mentor", "skill"
        ).get(pk=booking.pk)

        if action in ("accept", "reject"):
            create_notification(
                recipient=booking.learner,
                actor=request.user,
                event_type=f"booking_{action}ed" if action == "reject" else "booking_accepted",
                title=f"Booking {action.title()}ed" if action == "reject" else "Booking Accepted",
                message=f"{request.user.full_name} {action}ed your {booking.skill.name} booking.",
                link="/bookings",
            )
        elif action == "cancel":
            create_notification(
                recipient=booking.slot.mentor,
                actor=request.user,
                event_type="booking_cancelled",
                title="Booking Cancelled",
                message=f"{request.user.full_name} cancelled the {booking.skill.name} session.",
                link="/bookings",
            )
        elif action == "complete":
            if booking.status == Booking.Status.COMPLETED:
                recipient = booking.learner if request.user.id == booking.slot.mentor_id else booking.slot.mentor
                event_type = "session_completed"
                title = "Session Completed"
                message=f"{booking.skill.name} session is now marked as completed."
            else:
                recipient = booking.learner if request.user.id == booking.slot.mentor_id else booking.slot.mentor
                event_type = "session_completion_confirmed"
                title = "Completion Confirmed"
                message=f"{request.user.full_name} confirmed the session completion."

            create_notification(
                recipient=recipient,
                actor=request.user,
                event_type=event_type,
                title=title,
                message=message,
                link="/bookings",
            )

        return Response(BookingSerializer(booking).data)


class AvailabilitySlotCancelView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        with transaction.atomic():
            slot = get_object_or_404(
                AvailabilitySlot.objects.select_for_update(),
                pk=pk,
            )

            if slot.mentor_id != request.user.id:
                return Response(
                    {"detail": "Only the mentor who created this slot can cancel it."},
                    status=status.HTTP_403_FORBIDDEN,
                )

            if slot.status != AvailabilitySlot.Status.AVAILABLE:
                return Response(
                    {"detail": "Only available slots can be cancelled."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            active_booking = slot.bookings.filter(
                status__in=[Booking.Status.PENDING, Booking.Status.ACCEPTED]
            ).exists()

            if active_booking:
                return Response(
                    {"detail": "This slot has an active booking and cannot be cancelled."},
                    status=status.HTTP_409_CONFLICT,
                )

            slot.status = AvailabilitySlot.Status.CANCELLED
            slot.save(update_fields=["status"])

        return Response(
            {"detail": "Availability slot cancelled successfully."},
            status=status.HTTP_200_OK,
        )

from django.db import IntegrityError, transaction
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from bookings.models import Booking
from notifications.services import create_notification
from .models import Review
from .serializers import ReviewSerializer


class ReviewListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        reviews = Review.objects.filter(
            reviewer=request.user
        ) | Review.objects.filter(
            reviewee=request.user
        )
        reviews = reviews.select_related(
            "reviewer", "reviewee", "booking__skill"
        ).distinct()

        return Response(ReviewSerializer(reviews, many=True).data)

    def post(self, request):
        booking_id = request.data.get("booking")
        rating = request.data.get("rating")
        comment = str(request.data.get("comment", "")).strip()

        if not booking_id or rating is None:
            return Response(
                {"detail": "Booking and rating are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            rating = int(rating)
        except (TypeError, ValueError):
            return Response(
                {"rating": "Enter a valid rating from 1 to 5."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not 1 <= rating <= 5:
            return Response(
                {"rating": "Rating must be between 1 and 5."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if len(comment) > 1000:
            return Response(
                {"comment": "Comment cannot exceed 1000 characters."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            with transaction.atomic():
                booking = Booking.objects.select_for_update().select_related(
                    "slot"
                ).filter(pk=booking_id).first()

                if not booking:
                    return Response(
                        {"detail": "Booking not found."},
                        status=status.HTTP_404_NOT_FOUND,
                    )

                if booking.status != Booking.Status.COMPLETED:
                    return Response(
                        {"detail": "Only completed sessions can be reviewed."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                if request.user.id == booking.learner_id:
                    reviewee = booking.slot.mentor
                elif request.user.id == booking.slot.mentor_id:
                    reviewee = booking.learner
                else:
                    return Response(
                        {"detail": "You are not a participant in this booking."},
                        status=status.HTTP_403_FORBIDDEN,
                    )

                review = Review.objects.create(
                    booking=booking,
                    reviewer=request.user,
                    reviewee=reviewee,
                    rating=rating,
                    comment=comment,
                )

        except IntegrityError:
            return Response(
                {"detail": "You have already reviewed this session."},
                status=status.HTTP_409_CONFLICT,
            )

        create_notification(
            recipient=review.reviewee,
            actor=request.user,
            event_type="new_review",
            title="New Review Received",
            message=f"{request.user.full_name} gave you a {rating}-star review.",
            link="/bookings",
        )

        return Response(
            ReviewSerializer(review).data,
            status=status.HTTP_201_CREATED,
        )

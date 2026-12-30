from datetime import timedelta

from django.shortcuts import get_object_or_404
from rest_framework import status

from django.db.models import Avg, Count, Q
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from bookings.models import Booking
from connections.models import Connection
from learning_rooms.models import LearningRoom
from reviews.models import Review
from skills.models import UserSkill

from .permissions import IsPlatformAdmin


class AdminDashboardView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        booking_statuses = {
            item["status"]: item["total"]
            for item in Booking.objects.values("status").annotate(total=Count("id"))
        }

        recent_users = list(
            User.objects.order_by("-created_at")
            .values("id", "full_name", "email", "created_at", "is_active", "is_suspended")[:8]
        )

        return Response({
            "users": {
                "total": User.objects.count(),
                "active": User.objects.filter(is_active=True, is_suspended=False).count(),
                "verified": User.objects.filter(is_email_verified=True).count(),
                "suspended": User.objects.filter(is_suspended=True).count(),
                "new_today": User.objects.filter(created_at__date=timezone.localdate()).count(),
            },
            "skills": {
                "total": UserSkill.objects.count(),
                "teaching": UserSkill.objects.filter(skill_type=UserSkill.SkillType.TEACH).count(),
                "learning": UserSkill.objects.filter(skill_type=UserSkill.SkillType.LEARN).count(),
            },
            "connections": {
                "total": Connection.objects.count(),
                "pending": Connection.objects.filter(status=Connection.Status.PENDING).count(),
                "accepted": Connection.objects.filter(status=Connection.Status.ACCEPTED).count(),
            },
            "bookings": {
                "total": Booking.objects.count(),
                "pending": booking_statuses.get("PENDING", 0),
                "accepted": booking_statuses.get("ACCEPTED", 0),
                "completed": booking_statuses.get("COMPLETED", 0),
                "rejected": booking_statuses.get("REJECTED", 0),
                "cancelled": booking_statuses.get("CANCELLED", 0),
            },
            "learning_rooms": {
                "total": LearningRoom.objects.count(),
                "active": LearningRoom.objects.filter(is_active=True).count(),
            },
            "reviews": {
                "total": Review.objects.count(),
                "average_rating": round(Review.objects.aggregate(value=Avg("rating"))["value"] or 0, 2),
            },
            "recent_users": recent_users,
        })


class AdminAnalyticsView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        today = timezone.localdate()
        start_date = today - timedelta(days=29)

        def daily_counts(queryset):
            rows = (
                queryset.filter(created_at__date__gte=start_date, created_at__date__lte=today)
                .annotate(day=TruncDate("created_at"))
                .values("day")
                .annotate(total=Count("id"))
                .order_by("day")
            )
            counts = {row["day"]: row["total"] for row in rows}
            return [
                {"date": (start_date + timedelta(days=offset)).isoformat(),
                 "count": counts.get(start_date + timedelta(days=offset), 0)}
                for offset in range(30)
            ]

        return Response({
            "period": {
                "start": start_date.isoformat(),
                "end": today.isoformat(),
                "days": 30,
            },
            "registrations": daily_counts(User.objects.all()),
            "bookings": daily_counts(Booking.objects.all()),
            "reviews": daily_counts(Review.objects.all()),
            "totals": {
                "users": User.objects.count(),
                "bookings": Booking.objects.count(),
                "reviews": Review.objects.count(),
                "connections": Connection.objects.count(),
                "skills": UserSkill.objects.count(),
                "learning_rooms": LearningRoom.objects.count(),
            },
        })


class AdminUsersView(APIView):
    """Search and paginate platform accounts for authorized administrators."""

    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        queryset = User.objects.all().order_by("-created_at")

        search = (request.query_params.get("search") or "").strip()
        if search:
            queryset = queryset.filter(
                Q(full_name__icontains=search) | Q(email__icontains=search)
            )

        visibility = request.query_params.get("visibility")
        if visibility == "hidden":
            queryset = queryset.filter(is_hidden_by_admin=True)
        elif visibility == "visible":
            queryset = queryset.filter(is_hidden_by_admin=False)

        try:
            page = max(1, int(request.query_params.get("page", 1)))
            page_size = min(
                50,
                max(1, int(request.query_params.get("page_size", 20))),
            )
        except (TypeError, ValueError):
            return Response(
                {"detail": "page and page_size must be valid integers."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        total = queryset.count()
        start = (page - 1) * page_size

        users = queryset[start:start + page_size]
        results = [
            {
                "id": str(user.id),
                "full_name": user.full_name,
                "email": user.email,
                "role": user.role,
                "is_active": user.is_active,
                "is_suspended": user.is_suspended,
                "is_email_verified": user.is_email_verified,
                "is_hidden_by_admin": user.is_hidden_by_admin,
                "created_at": user.created_at,
            }
            for user in users
        ]

        return Response({
            "count": total,
            "page": page,
            "page_size": page_size,
            "results": results,
        })


class AdminUserVisibilityView(APIView):
    """Reversibly hide or restore an account without deleting its data."""

    permission_classes = [IsPlatformAdmin]

    def patch(self, request, user_id):
        value = request.data.get("is_hidden_by_admin")

        if type(value) is not bool:
            return Response(
                {"detail": "is_hidden_by_admin must be true or false."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        target = get_object_or_404(User, id=user_id)

        if value and target.role == "ADMIN":
            return Response(
                {"detail": "Administrator accounts cannot be hidden."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        target.is_hidden_by_admin = value
        target.save(update_fields=["is_hidden_by_admin", "updated_at"])

        return Response({
            "id": str(target.id),
            "is_hidden_by_admin": target.is_hidden_by_admin,
            "message": "Account hidden from public discovery."
                if value else "Account restored to public discovery.",
        })

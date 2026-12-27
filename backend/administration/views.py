from datetime import timedelta

from django.db.models import Avg, Count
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

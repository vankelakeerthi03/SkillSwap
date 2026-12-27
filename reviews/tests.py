from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from bookings.models import AvailabilitySlot, Booking
from skills.models import SkillCategory, UserSkill

from .models import Review


class ReviewTests(APITestCase):
    def setUp(self):
        self.mentor = User.objects.create_user(
            email="mentor_review@example.com",
            full_name="Mentor Review",
            password="StrongPassword!99",
            date_of_birth="1997-01-01",
        )
        self.learner = User.objects.create_user(
            email="learner_review@example.com",
            full_name="Learner Review",
            password="StrongPassword!99",
            date_of_birth="1998-02-02",
        )
        self.other = User.objects.create_user(
            email="other_review@example.com",
            full_name="Other Review",
            password="StrongPassword!99",
            date_of_birth="1999-03-03",
        )

        category = SkillCategory.objects.get(slug="programming")
        self.skill = UserSkill.objects.create(
            user=self.mentor,
            category=category,
            name="Python",
            skill_type=UserSkill.SkillType.TEACH,
            proficiency_level=UserSkill.Proficiency.ADVANCED,
        )

        start = timezone.now() - timedelta(days=2)
        self.slot = AvailabilitySlot.objects.create(
            mentor=self.mentor,
            starts_at=start,
            ends_at=start + timedelta(hours=1),
            status=AvailabilitySlot.Status.BOOKED,
        )
        self.booking = Booking.objects.create(
            slot=self.slot,
            learner=self.learner,
            skill=self.skill,
            status=Booking.Status.COMPLETED,
            mentor_confirmed_completed=True,
            learner_confirmed_completed=True,
        )
        self.url = reverse("review-list-create")

    def submit_review(self, rating=5, comment="Great session!"):
        return self.client.post(
            self.url,
            {
                "booking": str(self.booking.id),
                "rating": rating,
                "comment": comment,
            },
            format="json",
        )

    def test_learner_can_review_mentor_after_completed_session(self):
        self.client.force_authenticate(self.learner)
        response = self.submit_review()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["reviewee"], self.mentor.id)
        self.assertEqual(Review.objects.count(), 1)

    def test_mentor_can_review_learner_after_completed_session(self):
        self.client.force_authenticate(self.mentor)
        response = self.submit_review(rating=4)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["reviewee"], self.learner.id)

    def test_non_participant_cannot_review_booking(self):
        self.client.force_authenticate(self.other)
        response = self.submit_review()

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(Review.objects.count(), 0)

    def test_incomplete_booking_cannot_be_reviewed(self):
        self.booking.status = Booking.Status.ACCEPTED
        self.booking.save()

        self.client.force_authenticate(self.learner)
        response = self.submit_review()

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Review.objects.count(), 0)

    def test_duplicate_review_is_rejected(self):
        self.client.force_authenticate(self.learner)
        first = self.submit_review()
        second = self.submit_review(rating=4)

        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(Review.objects.count(), 1)

    def test_rating_must_be_between_one_and_five(self):
        self.client.force_authenticate(self.learner)

        for rating in (0, 6):
            response = self.submit_review(rating=rating)
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        self.assertEqual(Review.objects.count(), 0)

    def test_review_list_only_shows_given_or_received_reviews(self):
        Review.objects.create(
            booking=self.booking,
            reviewer=self.learner,
            reviewee=self.mentor,
            rating=5,
            comment="Helpful!",
        )

        self.client.force_authenticate(self.other)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 0)

        self.client.force_authenticate(self.mentor)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)

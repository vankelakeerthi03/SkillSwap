from datetime import timedelta

from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from connections.models import Connection
from skills.models import SkillCategory, UserSkill

from .models import AvailabilitySlot, Booking


class BookingTests(APITestCase):
    def setUp(self):
        self.mentor = User.objects.create_user(
            email="mentor_booking@example.com",
            full_name="Mentor One",
            password="StrongPassword!99",
            date_of_birth="1997-01-01",
        )
        self.learner = User.objects.create_user(
            email="learner_booking@example.com",
            full_name="Learner One",
            password="StrongPassword!99",
            date_of_birth="1998-02-02",
        )
        self.other = User.objects.create_user(
            email="other_booking@example.com",
            full_name="Other Learner",
            password="StrongPassword!99",
            date_of_birth="1999-03-03",
        )

        self.category = SkillCategory.objects.get(slug="programming")

        self.teach_skill = UserSkill.objects.create(
            user=self.mentor,
            category=self.category,
            name="Python",
            skill_type=UserSkill.SkillType.TEACH,
            proficiency_level=UserSkill.Proficiency.ADVANCED,
        )

        self.wrong_skill = UserSkill.objects.create(
            user=self.other,
            category=self.category,
            name="Django",
            skill_type=UserSkill.SkillType.TEACH,
            proficiency_level=UserSkill.Proficiency.INTERMEDIATE,
        )

        self.learner_skill = UserSkill.objects.create(
            user=self.learner,
            category=self.category,
            name="Python",
            skill_type=UserSkill.SkillType.LEARN,
            proficiency_level=UserSkill.Proficiency.BEGINNER,
        )

        self.connection = Connection.objects.create(
            requester=self.learner,
            receiver=self.mentor,
            status=Connection.Status.ACCEPTED,
        )

        self.start = timezone.now() + timedelta(days=2)
        self.end = self.start + timedelta(hours=1)

        self.slot = AvailabilitySlot.objects.create(
            mentor=self.mentor,
            starts_at=self.start,
            ends_at=self.end,
        )

        self.slots_url = reverse("booking-slots")
        self.bookings_url = reverse("booking-list-create")

    def create_booking(self, slot=None, skill=None):
        return self.client.post(
            self.bookings_url,
            {
                "slot": str((slot or self.slot).id),
                "skill": str((skill or self.teach_skill).id),
                "message": "I want to learn Python.",
            },
            format="json",
        )

    def test_mentor_can_create_availability_slot(self):
        self.client.force_authenticate(self.mentor)
        start = timezone.now() + timedelta(days=5)

        response = self.client.post(
            self.slots_url,
            {
                "starts_at": start.isoformat(),
                "ends_at": (start + timedelta(hours=1)).isoformat(),
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(AvailabilitySlot.objects.filter(mentor=self.mentor).count(), 2)

    def test_invalid_or_overlapping_slots_are_rejected(self):
        self.client.force_authenticate(self.mentor)

        invalid_start = timezone.now() + timedelta(days=6)
        invalid = self.client.post(
            self.slots_url,
            {
                "starts_at": invalid_start.isoformat(),
                "ends_at": (invalid_start - timedelta(minutes=30)).isoformat(),
            },
            format="json",
        )
        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)

        overlap = self.client.post(
            self.slots_url,
            {
                "starts_at": (self.start + timedelta(minutes=30)).isoformat(),
                "ends_at": (self.end + timedelta(minutes=30)).isoformat(),
            },
            format="json",
        )
        self.assertEqual(overlap.status_code, status.HTTP_409_CONFLICT)

    def test_future_available_slots_are_listed(self):
        self.client.force_authenticate(self.learner)
        response = self.client.get(self.slots_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["id"], str(self.slot.id))

    def test_learner_can_request_booking_with_accepted_connection(self):
        self.client.force_authenticate(self.learner)
        response = self.create_booking()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["status"], Booking.Status.PENDING)
        self.assertEqual(Booking.objects.count(), 1)

    def test_booking_requires_accepted_connection(self):
        self.connection.status = Connection.Status.REJECTED
        self.connection.save()

        self.client.force_authenticate(self.learner)
        response = self.create_booking()

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(Booking.objects.count(), 0)

    def test_learner_cannot_book_own_slot(self):
        self.slot.mentor = self.learner
        self.slot.save()

        self.client.force_authenticate(self.learner)
        response = self.create_booking()

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_booking_requires_mentor_teach_skill(self):
        self.client.force_authenticate(self.learner)

        wrong_owner = self.create_booking(skill=self.wrong_skill)
        self.assertEqual(wrong_owner.status_code, status.HTTP_400_BAD_REQUEST)

        learner_skill = self.create_booking(skill=self.learner_skill)
        self.assertEqual(learner_skill.status_code, status.HTTP_400_BAD_REQUEST)

    def test_duplicate_active_booking_is_prevented(self):
        self.client.force_authenticate(self.learner)
        first = self.create_booking()
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)

        self.client.force_authenticate(self.other)
        Connection.objects.create(
            requester=self.other,
            receiver=self.mentor,
            status=Connection.Status.ACCEPTED,
        )

        second = self.create_booking()
        self.assertEqual(second.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(Booking.objects.count(), 1)

    def test_mentor_can_accept_booking_and_slot_becomes_booked(self):
        self.client.force_authenticate(self.learner)
        created = self.create_booking()

        self.client.force_authenticate(self.mentor)
        response = self.client.post(
            reverse("booking-action", args=[created.data["id"], "accept"]),
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], Booking.Status.ACCEPTED)

        self.slot.refresh_from_db()
        self.assertEqual(self.slot.status, AvailabilitySlot.Status.BOOKED)

    def test_only_mentor_can_accept_or_reject(self):
        self.client.force_authenticate(self.learner)
        created = self.create_booking()

        accept = self.client.post(
            reverse("booking-action", args=[created.data["id"], "accept"]),
        )
        reject = self.client.post(
            reverse("booking-action", args=[created.data["id"], "reject"]),
        )

        self.assertEqual(accept.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(reject.status_code, status.HTTP_403_FORBIDDEN)

    def test_mentor_can_reject_and_slot_becomes_available(self):
        self.client.force_authenticate(self.learner)
        created = self.create_booking()

        self.client.force_authenticate(self.mentor)
        response = self.client.post(
            reverse("booking-action", args=[created.data["id"], "reject"]),
            {"response": "Please choose another time."},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], Booking.Status.REJECTED)

        self.slot.refresh_from_db()
        self.assertEqual(self.slot.status, AvailabilitySlot.Status.AVAILABLE)

    def test_learner_can_cancel_pending_booking(self):
        self.client.force_authenticate(self.learner)
        created = self.create_booking()

        response = self.client.post(
            reverse("booking-action", args=[created.data["id"], "cancel"]),
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], Booking.Status.CANCELLED)

        self.slot.refresh_from_db()
        self.assertEqual(self.slot.status, AvailabilitySlot.Status.AVAILABLE)

    def test_only_learner_can_cancel_booking(self):
        self.client.force_authenticate(self.learner)
        created = self.create_booking()

        self.client.force_authenticate(self.mentor)
        response = self.client.post(
            reverse("booking-action", args=[created.data["id"], "cancel"]),
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_booking_list_shows_only_involved_users_bookings(self):
        self.client.force_authenticate(self.learner)
        self.create_booking()

        self.client.force_authenticate(self.other)
        response = self.client.get(self.bookings_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 0)

    def test_booking_completes_only_after_both_participants_confirm(self):
        self.client.force_authenticate(self.learner)
        created = self.create_booking()

        self.client.force_authenticate(self.mentor)
        accepted = self.client.post(
            reverse("booking-action", args=[created.data["id"], "accept"]),
        )
        self.assertEqual(accepted.status_code, status.HTTP_200_OK)

        booking = Booking.objects.get(pk=created.data["id"])

        # Completion is not allowed before the session ends.
        self.client.force_authenticate(self.learner)
        early = self.client.post(
            reverse("booking-action", args=[booking.id, "complete"]),
        )
        self.assertEqual(early.status_code, status.HTTP_400_BAD_REQUEST)

        # Move the test session into the past.
        self.slot.starts_at = timezone.now() - timedelta(hours=2)
        self.slot.ends_at = timezone.now() - timedelta(hours=1)
        self.slot.save(update_fields=["starts_at", "ends_at"])

        learner_confirmation = self.client.post(
            reverse("booking-action", args=[booking.id, "complete"]),
        )
        self.assertEqual(learner_confirmation.status_code, status.HTTP_200_OK)
        self.assertEqual(learner_confirmation.data["status"], Booking.Status.ACCEPTED)
        self.assertTrue(learner_confirmation.data["learner_confirmed_completed"])
        self.assertFalse(learner_confirmation.data["mentor_confirmed_completed"])

        self.client.force_authenticate(self.mentor)
        mentor_confirmation = self.client.post(
            reverse("booking-action", args=[booking.id, "complete"]),
        )
        self.assertEqual(mentor_confirmation.status_code, status.HTTP_200_OK)
        self.assertEqual(mentor_confirmation.data["status"], Booking.Status.COMPLETED)
        self.assertTrue(mentor_confirmation.data["learner_confirmed_completed"])
        self.assertTrue(mentor_confirmation.data["mentor_confirmed_completed"])

    def test_unrelated_user_cannot_confirm_booking_completion(self):
        self.client.force_authenticate(self.learner)
        created = self.create_booking()

        self.client.force_authenticate(self.mentor)
        self.client.post(
            reverse("booking-action", args=[created.data["id"], "accept"]),
        )

        self.client.force_authenticate(self.other)
        response = self.client.post(
            reverse("booking-action", args=[created.data["id"], "complete"]),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

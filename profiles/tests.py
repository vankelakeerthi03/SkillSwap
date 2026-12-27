"""Automated tests for SkillSwap profiles, privacy, completion, and mentor discovery."""

from io import BytesIO

from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from skills.models import SkillCategory, UserSkill

from .models import UserProfile


def _make_avatar():
    buf = BytesIO()
    Image.new("RGB", (48, 48), color=(236, 72, 153)).save(buf, format="PNG")
    buf.seek(0)
    return SimpleUploadedFile("photo.png", buf.read(), content_type="image/png")


class ProfileAndDiscoveryTests(APITestCase):
    def setUp(self):
        self.alice = User.objects.create_user(
            email="alice@example.com",
            full_name="Alice Rao",
            password="StrongPassword!99",
            date_of_birth="1997-04-12",
            gender=User.Gender.FEMALE,
            is_email_verified=True,
        )
        self.bob = User.objects.create_user(
            email="bob@example.com",
            full_name="Bob Sharma",
            password="StrongPassword!99",
            date_of_birth="1995-08-22",
            gender=User.Gender.MALE,
            is_email_verified=True,
        )
        self.carol = User.objects.create_user(
            email="carol@example.com",
            full_name="Carol Private",
            password="StrongPassword!99",
            date_of_birth="1999-01-15",
            gender=User.Gender.FEMALE,
        )

        self.db_cat = SkillCategory.objects.get(slug="database-management")
        self.web_cat = SkillCategory.objects.get(slug="web-development")

        # Update Alice's profile
        self.alice.profile.headline = "Senior SQL & PostgreSQL Mentor"
        self.alice.profile.bio = "I enjoy helping beginners master databases and real queries."
        self.alice.profile.languages = ["English", "Telugu"]
        self.alice.profile.availability = ["Weekday Evenings", "Weekends"]
        self.alice.profile.experience_level = UserProfile.ExperienceLevel.ADVANCED
        self.alice.profile.location = "Hyderabad"
        self.alice.profile.show_location = False
        self.alice.profile.show_gender_for_matching = True
        self.alice.profile.save()

        # Bob opts out of gender matching
        self.bob.profile.headline = "Full-Stack React Mentor"
        self.bob.profile.languages = ["English", "Hindi"]
        self.bob.profile.availability = ["Weekends"]
        self.bob.profile.experience_level = UserProfile.ExperienceLevel.EXPERT
        self.bob.profile.show_gender_for_matching = False
        self.bob.profile.save()

        # Carol keeps profile private
        self.carol.profile.is_public = False
        self.carol.profile.save()

        UserSkill.objects.create(
            user=self.alice,
            category=self.db_cat,
            name="PostgreSQL",
            skill_type=UserSkill.SkillType.TEACH,
            proficiency_level=UserSkill.Proficiency.EXPERT,
        )
        UserSkill.objects.create(
            user=self.bob,
            category=self.web_cat,
            name="React",
            skill_type=UserSkill.SkillType.TEACH,
            proficiency_level=UserSkill.Proficiency.EXPERT,
        )
        UserSkill.objects.create(
            user=self.bob,
            category=self.db_cat,
            name="PostgreSQL",
            skill_type=UserSkill.SkillType.LEARN,
            proficiency_level=UserSkill.Proficiency.BEGINNER,
        )

    def test_profile_auto_created_on_registration(self):
        self.assertTrue(UserProfile.objects.filter(user=self.alice).exists())
        self.assertTrue(UserProfile.objects.filter(user=self.bob).exists())

    def test_edit_my_profile_and_upload_avatar_updates_completion(self):
        self.client.force_authenticate(self.carol)
        before = self.client.get(reverse("profiles-me-completion")).data["percentage"]

        res = self.client.patch(
            reverse("profiles-me"),
            {
                "headline": "Aspiring Python & Design Learner",
                "bio": "Passionate student excited to learn coding and UI design from mentors.",
                "languages": ["English"],
                "availability": ["Weekends"],
                "learning_goals": "Build my first full-stack web app.",
                "profile_picture": _make_avatar(),
            },
            format="multipart",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(res.data["profile_picture_url"])
        after = res.data["completion"]["percentage"]
        self.assertGreater(after, before)

    def test_public_profile_hides_private_fields_and_blocks_private_profile(self):
        self.client.force_authenticate(self.bob)
        res = self.client.get(reverse("profiles-detail", args=[self.alice.profile.id]))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertNotIn("email", res.data)
        self.assertNotIn("date_of_birth", res.data)
        self.assertEqual(res.data["location"], "")  # show_location=False

        # Private profile is blocked for non-owner
        priv = self.client.get(reverse("profiles-detail", args=[self.carol.profile.id]))
        self.assertEqual(priv.status_code, status.HTTP_403_FORBIDDEN)

        # Owner can view their own private profile
        self.client.force_authenticate(self.carol)
        own = self.client.get(reverse("profiles-detail", args=[self.carol.profile.id]))
        self.assertEqual(own.status_code, status.HTTP_200_OK)

    def test_mentor_search_category_and_voluntary_gender_preference(self):
        url = reverse("profiles-explore-mentors")
        self.client.force_authenticate(self.bob)

        # Search by skill
        by_skill = self.client.get(url, {"search": "PostgreSQL"})
        self.assertEqual(by_skill.status_code, status.HTTP_200_OK)
        self.assertEqual(by_skill.data["count"], 1)
        self.assertEqual(by_skill.data["results"][0]["full_name"], "Alice Rao")

        # Filter by category
        by_cat = self.client.get(url, {"category": "database-management"})
        self.assertEqual(by_cat.data["count"], 1)

        # Gender preference FEMALE matches Alice (opt-in)
        female = self.client.get(url, {"gender_preference": "FEMALE"})
        self.assertEqual(female.data["count"], 1)
        self.assertEqual(female.data["results"][0]["full_name"], "Alice Rao")

        # Gender preference MALE excludes Bob because show_gender_for_matching=False
        self.client.force_authenticate(self.alice)
        male = self.client.get(url, {"gender_preference": "MALE"})
        self.assertEqual(male.data["count"], 0)

    def test_mentor_directory_pagination(self):
        # Create 14 mentors to verify page_size pagination
        for i in range(14):
            u = User.objects.create_user(
                email=f"mentor{i}@example.com",
                full_name=f"Mentor {i}",
                password="StrongPassword!99",
                date_of_birth="1994-01-01",
            )
            UserSkill.objects.create(
                user=u,
                category=self.web_cat,
                name="JavaScript",
                skill_type=UserSkill.SkillType.TEACH,
            )

        res = self.client.get(reverse("profiles-explore-mentors"), {"page_size": 5})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data["results"]), 5)
        self.assertIsNotNone(res.data["next"])
        self.assertGreaterEqual(res.data["count"], 14)

    def test_member_directory_lists_public_learners_only(self):
        # Alice and Carol also have learning interests, but Alice is the
        # requesting user and Carol's profile is private.
        UserSkill.objects.create(
            user=self.alice,
            category=self.web_cat,
            name="Python",
            skill_type=UserSkill.SkillType.LEARN,
        )
        UserSkill.objects.create(
            user=self.carol,
            category=self.web_cat,
            name="Django",
            skill_type=UserSkill.SkillType.LEARN,
        )

        self.client.force_authenticate(self.alice)
        res = self.client.get(reverse("profiles-explore-members"))

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        names = [item["full_name"] for item in res.data["results"]]
        self.assertIn("Bob Sharma", names)
        self.assertNotIn("Alice Rao", names)
        self.assertNotIn("Carol Private", names)

    def test_member_directory_searches_learning_skills(self):
        self.client.force_authenticate(self.alice)

        res = self.client.get(
            reverse("profiles-explore-members"),
            {"search": "PostgreSQL", "category": "database-management"},
        )

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["count"], 1)
        self.assertEqual(res.data["results"][0]["full_name"], "Bob Sharma")

    def test_dashboard_summary_uses_real_db_counts(self):
        self.client.force_authenticate(self.bob)
        res = self.client.get(reverse("profiles-dashboard-summary"))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["teach_skills_count"], 1)
        self.assertEqual(res.data["learn_skills_count"], 1)
        # Alice teaches PostgreSQL which Bob wants to learn -> suggested!
        suggested_names = [m["full_name"] for m in res.data["suggested_mentors"]]
        self.assertIn("Alice Rao", suggested_names)

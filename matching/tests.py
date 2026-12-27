from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from skills.models import SkillCategory, UserSkill


class SmartMatchingTests(APITestCase):
    def setUp(self):
        self.learner = User.objects.create_user(
            email="learner_match@example.com",
            full_name="Learner One",
            password="StrongPassword!99",
            date_of_birth="1998-02-02",
        )
        self.mentor = User.objects.create_user(
            email="mentor_match@example.com",
            full_name="Mentor One",
            password="StrongPassword!99",
            date_of_birth="1996-06-06",
        )
        self.category = SkillCategory.objects.get(slug="programming")
        self.url = reverse("smart-recommendations")

    def test_unauthenticated_user_cannot_get_recommendations(self):
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_matching_recommends_mentor_with_requested_skill(self):
        UserSkill.objects.create(
            user=self.learner,
            category=self.category,
            name="Python",
            skill_type=UserSkill.SkillType.LEARN,
        )
        UserSkill.objects.create(
            user=self.mentor,
            category=self.category,
            name="Python",
            skill_type=UserSkill.SkillType.TEACH,
            proficiency_level=UserSkill.Proficiency.ADVANCED,
        )

        self.client.force_authenticate(self.learner)
        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        result = response.data["results"][0]
        self.assertEqual(result["user_id"], str(self.mentor.id))
        self.assertEqual(result["matched_skills"][0]["name"], "Python")
        self.assertGreater(result["match_percentage"], 0)

    def test_matching_does_not_recommend_private_profiles(self):
        UserSkill.objects.create(
            user=self.learner,
            category=self.category,
            name="Python",
            skill_type=UserSkill.SkillType.LEARN,
        )
        UserSkill.objects.create(
            user=self.mentor,
            category=self.category,
            name="Python",
            skill_type=UserSkill.SkillType.TEACH,
        )
        self.mentor.profile.is_public = False
        self.mentor.profile.save()

        self.client.force_authenticate(self.learner)
        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 0)

    def test_no_learning_skills_returns_helpful_message(self):
        self.client.force_authenticate(self.learner)
        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 0)
        self.assertIn("message", response.data)

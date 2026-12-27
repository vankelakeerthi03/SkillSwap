"""Automated tests for SkillSwap categories, skill CRUD, uniqueness, and exploration."""

from django.core.management import call_command
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User

from .models import SkillCategory, UserSkill


class SkillManagementTests(APITestCase):
    def setUp(self):
        self.user1 = User.objects.create_user(
            email="u1@example.com",
            full_name="Dev One",
            password="StrongPassword!99",
            date_of_birth="1998-02-02",
        )
        self.user2 = User.objects.create_user(
            email="u2@example.com",
            full_name="Dev Two",
            password="StrongPassword!99",
            date_of_birth="1996-06-06",
        )
        self.prog_cat = SkillCategory.objects.get(slug="programming")
        self.db_cat = SkillCategory.objects.get(slug="database-management")

    def test_nineteen_categories_seeded_idempotently(self):
        self.assertEqual(SkillCategory.objects.count(), 19)
        call_command("seed_skills")
        call_command("seed_skills")
        self.assertEqual(SkillCategory.objects.count(), 19)

        res = self.client.get(reverse("skills-categories"))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 19)

    def test_add_teach_and_learn_skills_and_prevent_case_insensitive_duplicates(self):
        self.client.force_authenticate(self.user1)
        url = reverse("skills-list-create")

        teach = self.client.post(
            url,
            {
                "category": str(self.prog_cat.id),
                "name": "Python",
                "skill_type": "TEACH",
                "proficiency_level": "ADVANCED",
                "experience_duration": "3 years",
            },
            format="json",
        )
        self.assertEqual(teach.status_code, status.HTTP_201_CREATED)

        # Same skill as LEARN is allowed
        learn = self.client.post(
            url,
            {
                "category": str(self.db_cat.id),
                "name": "SQL",
                "skill_type": "LEARN",
                "proficiency_level": "BEGINNER",
                "learning_goal": "Learn JOINs and indexing",
            },
            format="json",
        )
        self.assertEqual(learn.status_code, status.HTTP_201_CREATED)

        # Duplicate TEACH with different casing is blocked
        dup = self.client.post(
            url,
            {
                "category": str(self.prog_cat.id),
                "name": "  python  ",
                "skill_type": "TEACH",
                "proficiency_level": "EXPERT",
            },
            format="json",
        )
        self.assertEqual(dup.status_code, status.HTTP_400_BAD_REQUEST)

    def test_edit_and_delete_skill_enforces_ownership(self):
        skill = UserSkill.objects.create(
            user=self.user1,
            category=self.prog_cat,
            name="Django",
            skill_type=UserSkill.SkillType.TEACH,
            proficiency_level=UserSkill.Proficiency.INTERMEDIATE,
        )
        detail_url = reverse("skills-detail", args=[skill.id])

        # Another user cannot modify or delete
        self.client.force_authenticate(self.user2)
        self.assertEqual(
            self.client.patch(detail_url, {"name": "Hacked"}, format="json").status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(self.client.delete(detail_url).status_code, status.HTTP_404_NOT_FOUND)

        # Owner can update and delete
        self.client.force_authenticate(self.user1)
        upd = self.client.patch(detail_url, {"proficiency_level": "EXPERT"}, format="json")
        self.assertEqual(upd.status_code, status.HTTP_200_OK)
        self.assertEqual(upd.data["proficiency_level"], "EXPERT")

        self.assertEqual(self.client.delete(detail_url).status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(UserSkill.objects.filter(id=skill.id).exists())

    def test_explore_skills_and_details_respect_real_counts_and_privacy(self):
        skill = UserSkill.objects.create(
            user=self.user1,
            category=self.db_cat,
            name="SQL",
            skill_type=UserSkill.SkillType.TEACH,
            proficiency_level=UserSkill.Proficiency.ADVANCED,
        )
        UserSkill.objects.create(
            user=self.user2,
            category=self.db_cat,
            name="sql",
            skill_type=UserSkill.SkillType.LEARN,
            proficiency_level=UserSkill.Proficiency.BEGINNER,
        )
        self.user2.profile.show_learning_interests = False
        self.user2.profile.save()

        explore = self.client.get(reverse("skills-explore"), {"search": "sql"})
        self.assertEqual(explore.status_code, status.HTTP_200_OK)
        self.assertEqual(explore.data["count"], 1)
        self.assertEqual(explore.data["results"][0]["mentor_count"], 1)
        self.assertEqual(explore.data["results"][0]["learner_count"], 1)

        details = self.client.get(reverse("skills-details", args=[skill.id]))
        self.assertEqual(details.status_code, status.HTTP_200_OK)
        self.assertEqual(len(details.data["mentors"]), 1)
        # user2 hid learning interests
        self.assertEqual(len(details.data["learners"]), 0)

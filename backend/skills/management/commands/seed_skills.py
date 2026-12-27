"""Repeatable management command to seed the 19 canonical SkillSwap categories."""

from django.core.management.base import BaseCommand

from skills.models import SkillCategory
from skills.seed_data import seed_skill_categories


class Command(BaseCommand):
    help = "Seed the 19 canonical SkillSwap skill categories idempotently."

    def handle(self, *args, **options):
        created = seed_skill_categories(SkillCategory)
        total = SkillCategory.objects.count()
        self.stdout.write(
            self.style.SUCCESS(
                f"Skill categories ready: {created} newly created, {total} total in database."
            )
        )

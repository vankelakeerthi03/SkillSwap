from django.db import migrations

from skills.seed_data import seed_skill_categories


def seed_forward(apps, schema_editor):
    SkillCategory = apps.get_model("skills", "SkillCategory")
    seed_skill_categories(SkillCategory)


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ("skills", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(seed_forward, noop_reverse),
    ]

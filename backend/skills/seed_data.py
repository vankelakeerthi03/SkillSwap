"""Idempotent seed catalog for the 19 SkillSwap skill categories."""

from django.utils.text import slugify

DEFAULT_CATEGORIES = [
    ("Programming", "code-2", "Core programming languages, algorithms, and software craftsmanship."),
    ("Web Development", "globe", "Frontend, backend, APIs, HTML, CSS, JavaScript, React, and Django."),
    ("Mobile Development", "smartphone", "Android, iOS, Flutter, and React Native application building."),
    ("Data Science", "bar-chart-3", "Data analysis, statistics, visualization, Python notebooks, and insights."),
    ("Artificial Intelligence", "sparkles", "LLMs, prompt engineering, generative AI, and intelligent systems."),
    ("Machine Learning", "cpu", "Supervised learning, neural networks, evaluation, and model deployment."),
    ("Database Management", "database", "SQL, PostgreSQL, schema design, indexing, and query optimization."),
    ("Cloud Computing", "cloud", "AWS, GCP, Azure, Docker, Kubernetes, and cloud infrastructure."),
    ("Cybersecurity", "shield", "Ethical hacking, secure coding, network defense, and app security."),
    ("UI/UX Design", "palette", "User research, wireframing, Figma prototyping, and visual interfaces."),
    ("Graphic Design", "pen-tool", "Branding, illustration, typography, posters, and digital artwork."),
    ("Digital Marketing", "megaphone", "SEO, content strategy, social growth, and analytics."),
    ("Communication", "message-circle", "Public speaking, active listening, writing, and storytelling."),
    ("Languages", "languages", "English, Telugu, spoken fluency, grammar, and cross-cultural exchange."),
    ("Business", "briefcase", "Product thinking, entrepreneurship, operations, and leadership."),
    ("Finance", "trending-up", "Personal finance, accounting fundamentals, budgeting, and investing."),
    ("Mathematics", "sigma", "Calculus, linear algebra, probability, discrete math, and problem solving."),
    ("Career Development", "compass", "Interview preparation, resume reviews, portfolios, and mentorship."),
    ("Other Skills", "heart-handshake", "Music, productivity, hobbies, crafts, and community knowledge."),
]


def seed_skill_categories(SkillCategory):
    """Create or update the 19 canonical categories without creating duplicates."""
    created_count = 0
    for index, (name, icon, description) in enumerate(DEFAULT_CATEGORIES, start=1):
        slug = slugify(name)
        _, created = SkillCategory.objects.update_or_create(
            slug=slug,
            defaults={
                "name": name,
                "icon": icon,
                "description": description,
                "display_order": index,
            },
        )
        if created:
            created_count += 1
    return created_count

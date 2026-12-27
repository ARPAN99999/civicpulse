from django.db import migrations

DEFAULT_CATEGORIES = [
    {
        "name": "Roads & Potholes",
        "slug": "roads-potholes",
        "description": "Potholes, damaged roads, broken footpaths and road markings.",
        "color": "#F59E0B",
        "icon": "construction",
    },
    {
        "name": "Streetlights",
        "slug": "streetlights",
        "description": "Faulty, flickering or missing streetlights.",
        "color": "#EAB308",
        "icon": "lightbulb",
    },
    {
        "name": "Water Supply",
        "slug": "water-supply",
        "description": "Water leaks, low pressure, contaminated or interrupted supply.",
        "color": "#0EA5E9",
        "icon": "droplets",
    },
    {
        "name": "Drainage & Sewage",
        "slug": "drainage-sewage",
        "description": "Blocked drains, overflowing sewers and waterlogging.",
        "color": "#2563EB",
        "icon": "waves",
    },
    {
        "name": "Waste Management",
        "slug": "waste-management",
        "description": "Missed garbage collection, illegal dumping and overflowing bins.",
        "color": "#16A34A",
        "icon": "trash-2",
    },
    {
        "name": "Public Safety",
        "slug": "public-safety",
        "description": "Unsafe structures, open manholes, hazards and damaged public property.",
        "color": "#DC2626",
        "icon": "shield-alert",
    },
    {
        "name": "Parks & Trees",
        "slug": "parks-trees",
        "description": "Damaged parks, fallen trees and green space maintenance.",
        "color": "#15803D",
        "icon": "trees",
    },
    {
        "name": "Noise Pollution",
        "slug": "noise-pollution",
        "description": "Excessive noise from construction, events or equipment.",
        "color": "#9333EA",
        "icon": "volume-2",
    },
    {
        "name": "Air Pollution",
        "slug": "air-pollution",
        "description": "Smoke, dust, odour and other air quality concerns.",
        "color": "#64748B",
        "icon": "wind",
    },
    {
        "name": "Other",
        "slug": "other",
        "description": "Any civic issue that does not fit the other categories.",
        "color": "#6B7280",
        "icon": "clipboard-list",
    },
]


def seed_categories(apps, schema_editor):
    Category = apps.get_model("complaints", "Category")
    for entry in DEFAULT_CATEGORIES:
        Category.objects.get_or_create(
            slug=entry["slug"],
            defaults={
                "name": entry["name"],
                "description": entry["description"],
                "color": entry["color"],
                "icon": entry["icon"],
                "is_active": True,
            },
        )


def remove_categories(apps, schema_editor):
    Category = apps.get_model("complaints", "Category")
    Category.objects.filter(
        slug__in=[entry["slug"] for entry in DEFAULT_CATEGORIES],
        complaints__isnull=True,
    ).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("complaints", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(seed_categories, remove_categories),
    ]

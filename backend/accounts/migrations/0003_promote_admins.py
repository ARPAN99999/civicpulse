from django.db import migrations
from django.db.models import Q


def promote_existing_admins(apps, schema_editor):
    """Existing Django superusers/staff predate the role field: make them ADMIN."""
    User = apps.get_model("accounts", "User")
    User.objects.filter(Q(is_superuser=True) | Q(is_staff=True)).update(role="ADMIN")


def noop(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0002_user_department_user_phone_user_role"),
    ]

    operations = [
        migrations.RunPython(promote_existing_admins, noop),
    ]

import secrets
import uuid

from django.conf import settings
from django.core.validators import RegexValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone
from django.utils.text import slugify

from .validators import validate_image_file

HEX_COLOR_VALIDATOR = RegexValidator(
    regex=r"^#[0-9A-Fa-f]{6}$",
    message="Color must be a hex value such as #2563EB.",
)


def generate_complaint_id():
    """Readable, unique public complaint identifier, e.g. CP-2026-8F3A2B1C."""
    return f"CP-{timezone.now().year}-{secrets.token_hex(4).upper()}"


def complaint_photo_path(instance, filename):
    extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else "jpg"
    return f"complaints/{timezone.now():%Y/%m}/{uuid.uuid4().hex}.{extension}"


def resolution_photo_path(instance, filename):
    extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else "jpg"
    return f"resolutions/{timezone.now():%Y/%m}/{uuid.uuid4().hex}.{extension}"


class Category(models.Model):
    """Complaint category, e.g. Roads & Potholes."""

    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=120, unique=True, blank=True)
    description = models.TextField(blank=True)
    color = models.CharField(max_length=7, default="#2563EB", validators=[HEX_COLOR_VALIDATOR])
    icon = models.CharField(
        max_length=50,
        default="clipboard-list",
        help_text="Lucide icon name used by the frontend.",
    )
    default_department = models.ForeignKey(
        "departments.Department",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="default_categories",
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "categories"

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        self.name = self.name.strip()
        if not self.slug:
            base = slugify(self.name) or "category"
            slug = base
            while Category.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f"{base}-{secrets.token_hex(2)}"
            self.slug = slug
        super().save(*args, **kwargs)


class Priority(models.TextChoices):
    LOW = "LOW", "Low"
    MEDIUM = "MEDIUM", "Medium"
    HIGH = "HIGH", "High"
    URGENT = "URGENT", "Urgent"


class Status(models.TextChoices):
    SUBMITTED = "SUBMITTED", "Submitted"
    UNDER_REVIEW = "UNDER_REVIEW", "Under review"
    IN_PROGRESS = "IN_PROGRESS", "In progress"
    RESOLVED = "RESOLVED", "Resolved"
    VERIFIED = "VERIFIED", "Verified"
    REOPENED = "REOPENED", "Reopened"
    REJECTED = "REJECTED", "Rejected"


# Statuses considered resolved for analytics purposes.
RESOLVED_STATUSES = (Status.RESOLVED, Status.VERIFIED)


class Complaint(models.Model):
    complaint_id = models.CharField(
        max_length=24,
        unique=True,
        default=generate_complaint_id,
        editable=False,
    )
    citizen = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="complaints",
    )
    category = models.ForeignKey(
        Category, on_delete=models.PROTECT, related_name="complaints"
    )
    title = models.CharField(max_length=160)
    description = models.TextField()
    address = models.CharField(max_length=255)
    area = models.CharField(
        max_length=120, blank=True, help_text="Ward, locality or neighbourhood (optional)."
    )
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)
    photo = models.ImageField(
        upload_to=complaint_photo_path,
        blank=True,
        null=True,
        validators=[validate_image_file],
    )
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.SUBMITTED, db_index=True
    )
    priority = models.CharField(
        max_length=10, choices=Priority.choices, default=Priority.MEDIUM
    )
    department = models.ForeignKey(
        "departments.Department",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="complaints",
    )
    assigned_officer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="assigned_complaints",
        limit_choices_to={"role": "AUTHORITY"},
    )
    resolution_note = models.TextField(blank=True)
    resolution_photo = models.ImageField(
        upload_to=resolution_photo_path,
        blank=True,
        null=True,
        validators=[validate_image_file],
    )
    rejection_reason = models.TextField(blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    citizen_verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status", "created_at"], name="complaint_status_created_idx"),
            models.Index(fields=["category", "status"], name="complaint_category_status_idx"),
            models.Index(fields=["department", "status"], name="complaint_dept_status_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(latitude__gte=-90, latitude__lte=90),
                name="complaint_latitude_range",
            ),
            models.CheckConstraint(
                condition=Q(longitude__gte=-180, longitude__lte=180),
                name="complaint_longitude_range",
            ),
        ]

    def __str__(self):
        return f"{self.complaint_id} — {self.title}"


class ComplaintHistory(models.Model):
    """Append-only history of events on a complaint."""

    class Event(models.TextChoices):
        CREATED = "CREATED", "Complaint created"
        STATUS_CHANGED = "STATUS_CHANGED", "Status changed"
        ASSIGNED = "ASSIGNED", "Assigned"

    complaint = models.ForeignKey(
        Complaint, on_delete=models.CASCADE, related_name="history"
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="complaint_actions",
    )
    event = models.CharField(max_length=20, choices=Event.choices)
    from_status = models.CharField(max_length=20, choices=Status.choices, blank=True)
    to_status = models.CharField(max_length=20, choices=Status.choices, blank=True)
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        verbose_name_plural = "complaint history"

    def __str__(self):
        return f"{self.complaint.complaint_id}: {self.get_event_display()}"

from django.conf import settings
from django.db import models


class NotificationType(models.TextChoices):
    STATUS_UPDATE = "status_update", "Status update"
    ASSIGNMENT = "assignment", "Assignment"
    RESOLUTION = "resolution", "Resolution"
    VERIFICATION = "verification", "Verification"
    SYSTEM = "system", "System"


class Notification(models.Model):
    """An in-app notification for a single user."""

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    complaint = models.ForeignKey(
        "complaints.Complaint",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    notification_type = models.CharField(
        max_length=30,
        choices=NotificationType.choices,
        default=NotificationType.SYSTEM,
    )
    title = models.CharField(max_length=150)
    message = models.TextField()
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["recipient", "is_read", "-created_at"]),
        ]

    def __str__(self):
        return f"{self.recipient.email}: {self.title}"

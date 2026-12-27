from .models import Notification


def notify(*, recipient, notification_type, title, message, complaint=None):
    """Create a single in-app notification. Silently ignores a missing recipient."""
    if recipient is None:
        return None
    return Notification.objects.create(
        recipient=recipient,
        complaint=complaint,
        notification_type=notification_type,
        title=title[:150],
        message=message,
    )


def notify_many(*, recipients, notification_type, title, message, complaint=None):
    """Create the same notification for several users (duplicates removed)."""
    unique = {}
    for user in recipients:
        if user is not None and getattr(user, "is_active", True) and user.pk:
            unique[user.pk] = user
    if not unique:
        return []
    return Notification.objects.bulk_create(
        [
            Notification(
                recipient=user,
                complaint=complaint,
                notification_type=notification_type,
                title=title[:150],
                message=message,
            )
            for user in unique.values()
        ]
    )

from rest_framework.permissions import BasePermission

from .models import Status


class IsComplaintOwnerEditable(BasePermission):
    """Only the citizen who filed a complaint may edit it, and only before work starts."""

    message = "You can only edit your own complaint while it is submitted or under review."

    def has_object_permission(self, request, view, obj):
        return obj.citizen_id == request.user.id and obj.status in (
            Status.SUBMITTED,
            Status.UNDER_REVIEW,
        )

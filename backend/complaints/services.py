"""Business rules for complaint visibility, assignment, status workflow and verification."""

from datetime import date

from django.db import transaction
from django.db.models import Case, IntegerField, Q, Value, When
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from accounts.models import Role, User
from accounts.permissions import user_role
from notifications.models import NotificationType
from notifications.services import notify, notify_many

from .models import Complaint, ComplaintHistory, Priority, RESOLVED_STATUSES, Status

ALLOWED_TRANSITIONS = {
    Status.SUBMITTED: {Status.UNDER_REVIEW, Status.IN_PROGRESS, Status.REJECTED},
    Status.UNDER_REVIEW: {Status.IN_PROGRESS, Status.REJECTED},
    Status.IN_PROGRESS: {Status.RESOLVED, Status.REJECTED},
    Status.REOPENED: {
        Status.UNDER_REVIEW,
        Status.IN_PROGRESS,
        Status.RESOLVED,
        Status.REJECTED,
    },
    Status.RESOLVED: set(),
    Status.VERIFIED: set(),
    Status.REJECTED: set(),
}

ASSIGNABLE_STATUSES = (
    Status.SUBMITTED,
    Status.UNDER_REVIEW,
    Status.IN_PROGRESS,
    Status.REOPENED,
)

PRIORITY_RANK = {
    Priority.URGENT: 0,
    Priority.HIGH: 1,
    Priority.MEDIUM: 2,
    Priority.LOW: 3,
}


def visible_complaints(user):
    """Complaints the given user is allowed to see.

    - Citizens: only their own complaints.
    - Authority officers: complaints assigned to them or to their department.
    - Administrators: everything.
    """
    role = user_role(user)
    queryset = Complaint.objects.all()
    if role == Role.ADMIN:
        return queryset
    if role == Role.AUTHORITY:
        if user.department_id:
            return queryset.filter(
                Q(assigned_officer=user) | Q(department_id=user.department_id)
            ).distinct()
        return queryset.filter(assigned_officer=user)
    return queryset.filter(citizen=user)


def authority_can_manage(user, complaint):
    """Whether a user may change workflow fields (status/assignment) on a complaint."""
    role = user_role(user)
    if role == Role.ADMIN:
        return True
    if role != Role.AUTHORITY:
        return False
    if complaint.assigned_officer_id == user.id:
        return True
    return bool(user.department_id and complaint.department_id == user.department_id)


def _parse_date(value):
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        return None


def filter_complaints(queryset, params, user=None):
    """Apply list filters and search from query parameters."""
    status_param = params.get("status")
    if status_param:
        requested = [s.strip().upper() for s in status_param.split(",") if s.strip()]
        valid = [s for s in requested if s in Status.values]
        if valid:
            queryset = queryset.filter(status__in=valid)

    category = params.get("category")
    if category:
        if category.isdigit():
            queryset = queryset.filter(category_id=int(category))
        else:
            queryset = queryset.filter(category__slug=category)

    priority = params.get("priority")
    if priority and priority.upper() in Priority.values:
        queryset = queryset.filter(priority=priority.upper())

    department = params.get("department")
    if department:
        if department.lower() in ("none", "null", "unassigned"):
            queryset = queryset.filter(department__isnull=True)
        elif department.isdigit():
            queryset = queryset.filter(department_id=int(department))

    assigned_to = params.get("assigned_to")
    if assigned_to:
        lowered = assigned_to.lower()
        if lowered == "me" and user is not None:
            queryset = queryset.filter(assigned_officer=user)
        elif lowered in ("none", "null", "unassigned"):
            queryset = queryset.filter(assigned_officer__isnull=True)
        elif assigned_to.isdigit():
            queryset = queryset.filter(assigned_officer_id=int(assigned_to))

    search = params.get("search", "").strip()
    if search:
        queryset = queryset.filter(
            Q(complaint_id__icontains=search)
            | Q(title__icontains=search)
            | Q(description__icontains=search)
            | Q(address__icontains=search)
            | Q(area__icontains=search)
            | Q(citizen__email__icontains=search)
            | Q(citizen__full_name__icontains=search)
        )

    date_from = _parse_date(params.get("date_from"))
    if date_from:
        queryset = queryset.filter(created_at__date__gte=date_from)
    date_to = _parse_date(params.get("date_to"))
    if date_to:
        queryset = queryset.filter(created_at__date__lte=date_to)

    ordering = (params.get("ordering") or "newest").lower()
    if ordering == "oldest":
        return queryset.order_by("created_at")
    if ordering == "priority":
        return queryset.annotate(
            _priority_rank=Case(
                *[When(priority=key, then=Value(rank)) for key, rank in PRIORITY_RANK.items()],
                default=Value(9),
                output_field=IntegerField(),
            )
        ).order_by("_priority_rank", "-created_at")
    return queryset.order_by("-created_at")


def _officer_recipients(complaint, exclude=None):
    """Officers responsible for a complaint, falling back to admins."""
    if complaint.assigned_officer_id and complaint.assigned_officer.is_active:
        recipients = [complaint.assigned_officer]
    elif complaint.department_id:
        recipients = list(
            User.objects.filter(
                role=Role.AUTHORITY,
                is_active=True,
                department_id=complaint.department_id,
            ).select_related("department")
        )
    else:
        recipients = list(User.objects.filter(role=Role.ADMIN, is_active=True))
    if exclude is not None:
        recipients = [u for u in recipients if u.pk != exclude.pk]
    return recipients


def _display_name(user):
    return user.full_name or user.email


@transaction.atomic
def assign_complaint(
    complaint, actor, *, department, assigned_officer=None, priority=None, note=""
):
    """Assign (or reassign) a complaint to a department and optionally an officer."""
    if user_role(actor) != Role.ADMIN:
        raise PermissionDenied("Only administrators can assign complaints.")

    complaint = Complaint.objects.select_for_update().get(pk=complaint.pk)

    if complaint.status not in ASSIGNABLE_STATUSES:
        raise ValidationError(
            {
                "status": (
                    f"Complaints with status '{complaint.get_status_display()}' "
                    "cannot be assigned or reassigned."
                )
            }
        )
    if not department.is_active:
        raise ValidationError(
            {"department": "Complaints cannot be assigned to an inactive department."}
        )
    if assigned_officer is not None:
        if assigned_officer.role != Role.AUTHORITY or not assigned_officer.is_active:
            raise ValidationError(
                {"assigned_officer": "The assigned officer must be an active authority user."}
            )
        if assigned_officer.department_id != department.id:
            raise ValidationError(
                {
                    "assigned_officer": (
                        "The selected officer does not belong to the chosen department."
                    )
                }
            )

    old_status = complaint.status
    old_officer_id = complaint.assigned_officer_id
    complaint.department = department
    complaint.assigned_officer = assigned_officer
    if priority:
        complaint.priority = priority
    if old_status == Status.SUBMITTED:
        complaint.status = Status.UNDER_REVIEW
    complaint.save()

    note = (note or "").strip()
    summary_parts = [f"Assigned to {department.name}."]
    if assigned_officer is not None:
        summary_parts.append(f"Officer: {_display_name(assigned_officer)}.")
    elif old_officer_id is not None:
        summary_parts.append("Officer assignment cleared.")
    if priority:
        summary_parts.append(f"Priority: {complaint.get_priority_display()}.")
    if note:
        summary_parts.append(f"Note: {note}")

    ComplaintHistory.objects.create(
        complaint=complaint,
        actor=actor,
        event=ComplaintHistory.Event.ASSIGNED,
        from_status=old_status,
        to_status=complaint.status,
        note=" ".join(summary_parts),
    )

    if assigned_officer is not None:
        notify(
            recipient=assigned_officer,
            notification_type=NotificationType.ASSIGNMENT,
            title=f"New complaint assigned: {complaint.complaint_id}",
            message=(
                f"'{complaint.title}' in {complaint.area or complaint.address} has been "
                f"assigned to you. Priority: {complaint.get_priority_display()}."
            ),
            complaint=complaint,
        )
    elif old_officer_id != (assigned_officer.pk if assigned_officer else None):
        teammates = [
            u
            for u in User.objects.filter(
                role=Role.AUTHORITY, is_active=True, department=department
            )
            if u.pk != actor.pk
        ]
        notify_many(
            recipients=teammates,
            notification_type=NotificationType.ASSIGNMENT,
            title=f"New complaint for {department.name}: {complaint.complaint_id}",
            message=(
                f"'{complaint.title}' in {complaint.area or complaint.address} has been "
                f"assigned to your department. Priority: {complaint.get_priority_display()}."
            ),
            complaint=complaint,
        )

    status_note = ""
    if complaint.status != old_status:
        status_note = f" It is now marked as '{complaint.get_status_display()}'."
    officer_note = (
        f" Officer: {_display_name(assigned_officer)}."
        if assigned_officer is not None
        else ""
    )
    notify(
        recipient=complaint.citizen,
        notification_type=NotificationType.ASSIGNMENT,
        title=f"Complaint {complaint.complaint_id} assigned to {department.name}",
        message=(
            f"Your complaint '{complaint.title}' has been assigned to {department.name}."
            f"{officer_note}{status_note}"
        ),
        complaint=complaint,
    )
    return complaint


@transaction.atomic
def update_complaint_status(
    complaint, actor, *, to_status, note="", resolution_photo=None
):
    """Move a complaint through the authority workflow and notify the citizen."""
    role = user_role(actor)
    if role not in (Role.AUTHORITY, Role.ADMIN):
        raise PermissionDenied("Only authority officers or administrators can update status.")

    complaint = Complaint.objects.select_for_update().get(pk=complaint.pk)

    if role == Role.AUTHORITY and not authority_can_manage(actor, complaint):
        raise PermissionDenied(
            "You can only update complaints assigned to you or your department."
        )

    if to_status not in Status.values:
        raise ValidationError({"status": "Invalid status."})

    current = complaint.status
    allowed = set(ALLOWED_TRANSITIONS.get(current, set()))
    if role == Role.ADMIN and current == Status.RESOLVED:
        # Administrators may reopen a resolved complaint awaiting citizen verification.
        allowed.update({Status.IN_PROGRESS, Status.REOPENED})

    if to_status == current:
        raise ValidationError({"status": "The complaint is already in this status."})
    if to_status not in allowed:
        raise ValidationError(
            {
                "status": (
                    f"Cannot change status from '{complaint.get_status_display()}' "
                    f"to '{Status(to_status).label}'."
                )
            }
        )

    note = (note or "").strip()
    if to_status == Status.RESOLVED and not note:
        raise ValidationError(
            {"note": "A resolution summary is required when resolving a complaint."}
        )
    if to_status == Status.REJECTED and not note:
        raise ValidationError(
            {"note": "A reason is required when rejecting a complaint."}
        )

    now = timezone.now()
    complaint.status = to_status
    if to_status == Status.RESOLVED:
        complaint.resolution_note = note
        if resolution_photo is not None:
            complaint.resolution_photo = resolution_photo
        complaint.resolved_at = now
        complaint.rejection_reason = ""
    elif to_status == Status.REJECTED:
        complaint.rejection_reason = note
        complaint.resolved_at = None
    elif current == Status.RESOLVED:
        # Admin reopened a resolved complaint.
        complaint.resolved_at = None
        complaint.resolution_note = ""
        complaint.resolution_photo = None
    complaint.save()

    ComplaintHistory.objects.create(
        complaint=complaint,
        actor=actor,
        event=ComplaintHistory.Event.STATUS_CHANGED,
        from_status=current,
        to_status=to_status,
        note=note,
    )

    if to_status == Status.RESOLVED:
        notify(
            recipient=complaint.citizen,
            notification_type=NotificationType.RESOLUTION,
            title="Complaint resolved — please verify",
            message=(
                f"Your complaint {complaint.complaint_id} has been marked as resolved. "
                f"Resolution: {note} Please verify the resolution or reopen the complaint "
                "if the issue persists."
            ),
            complaint=complaint,
        )
    elif to_status == Status.REJECTED:
        notify(
            recipient=complaint.citizen,
            notification_type=NotificationType.STATUS_UPDATE,
            title="Complaint rejected",
            message=(
                f"Your complaint {complaint.complaint_id} was rejected. Reason: {note}"
            ),
            complaint=complaint,
        )
    else:
        update_note = f" Note: {note}" if note else ""
        notify(
            recipient=complaint.citizen,
            notification_type=NotificationType.STATUS_UPDATE,
            title=f"Complaint status updated: {complaint.get_status_display()}",
            message=(
                f"Your complaint {complaint.complaint_id} is now "
                f"'{complaint.get_status_display()}'.{update_note}"
            ),
            complaint=complaint,
        )
    return complaint


@transaction.atomic
def verify_resolution(complaint, actor, *, action, note=""):
    """Citizen verifies that a resolution worked, or reopens the complaint."""
    complaint = Complaint.objects.select_for_update().get(pk=complaint.pk)

    if complaint.citizen_id != actor.pk:
        raise PermissionDenied(
            "Only the citizen who filed this complaint can verify or reopen it."
        )
    if complaint.status != Status.RESOLVED:
        raise ValidationError(
            {
                "status": (
                    "Only complaints that are resolved and awaiting verification can "
                    "be verified or reopened."
                )
            }
        )
    if action not in ("verify", "reopen"):
        raise ValidationError({"action": "Action must be 'verify' or 'reopen'."})

    note = (note or "").strip()
    if action == "reopen" and not note:
        raise ValidationError(
            {"note": "Please describe why the resolution is not acceptable."}
        )

    previous = complaint.status
    now = timezone.now()
    if action == "verify":
        complaint.status = Status.VERIFIED
        complaint.citizen_verified_at = now
        history_note = note or "Citizen verified the resolution."
    else:
        complaint.status = Status.REOPENED
        complaint.resolved_at = None
        history_note = note
    complaint.save()

    ComplaintHistory.objects.create(
        complaint=complaint,
        actor=actor,
        event=ComplaintHistory.Event.STATUS_CHANGED,
        from_status=previous,
        to_status=complaint.status,
        note=history_note,
    )

    recipients = _officer_recipients(complaint, exclude=actor)
    citizen_name = _display_name(actor)
    if action == "verify":
        notify_many(
            recipients=recipients,
            notification_type=NotificationType.VERIFICATION,
            title=f"Resolution verified: {complaint.complaint_id}",
            message=(
                f"{citizen_name} verified the resolution for '{complaint.title}'. "
                "The complaint is now closed as verified."
            ),
            complaint=complaint,
        )
    else:
        notify_many(
            recipients=recipients,
            notification_type=NotificationType.VERIFICATION,
            title=f"Resolution disputed: {complaint.complaint_id}",
            message=(
                f"{citizen_name} reopened '{complaint.title}'. Reason: {note}"
            ),
            complaint=complaint,
        )
    return complaint

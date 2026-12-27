from datetime import timedelta

from django.db.models import Count, Q
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Role
from accounts.permissions import IsAuthorityOrAdmin, user_role
from complaints.models import (
    Category,
    Complaint,
    Priority,
    RESOLVED_STATUSES,
    Status,
)
from complaints.services import visible_complaints
from departments.models import Department


def _resolution_rate(resolved, total):
    return round((resolved / total) * 100, 1) if total else 0.0


class OverviewView(APIView):
    """Role-scoped complaint overview for dashboards and charts."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = visible_complaints(request.user)

        try:
            days = int(request.query_params.get("days", 30))
        except (TypeError, ValueError):
            days = 30
        days = max(7, min(days, 90))

        total = queryset.count()
        status_counts = {
            row["status"]: row["count"]
            for row in queryset.order_by().values("status").annotate(count=Count("id"))
        }
        resolved = status_counts.get(Status.RESOLVED, 0) + status_counts.get(
            Status.VERIFIED, 0
        )
        rejected = status_counts.get(Status.REJECTED, 0)
        verified = status_counts.get(Status.VERIFIED, 0)
        pending = total - resolved - rejected

        by_status = [
            {"status": status.value, "label": status.label, "count": status_counts.get(status.value, 0)}
            for status in Status
        ]

        category_rows = (
            queryset.order_by()
            .values("category_id", "category__name", "category__color", "category__icon")
            .annotate(count=Count("id"))
            .order_by("-count")
        )
        by_category = [
            {
                "category_id": row["category_id"],
                "name": row["category__name"],
                "color": row["category__color"],
                "icon": row["category__icon"],
                "count": row["count"],
            }
            for row in category_rows
        ]

        priority_counts = {
            row["priority"]: row["count"]
            for row in queryset.order_by().values("priority").annotate(count=Count("id"))
        }
        by_priority = [
            {
                "priority": priority.value,
                "label": priority.label,
                "count": priority_counts.get(priority.value, 0),
            }
            for priority in Priority
        ]

        today = timezone.localdate()
        start = today - timedelta(days=days - 1)
        created_rows = (
            queryset.filter(created_at__date__gte=start)
            .order_by()
            .annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(count=Count("id"))
        )
        resolved_rows = (
            queryset.filter(resolved_at__isnull=False, resolved_at__date__gte=start)
            .order_by()
            .annotate(day=TruncDate("resolved_at"))
            .values("day")
            .annotate(count=Count("id"))
        )
        created_map = {row["day"]: row["count"] for row in created_rows}
        resolved_map = {row["day"]: row["count"] for row in resolved_rows}
        trend = []
        for offset in range(days):
            day = start + timedelta(days=offset)
            trend.append(
                {
                    "date": day.isoformat(),
                    "created": created_map.get(day, 0),
                    "resolved": resolved_map.get(day, 0),
                }
            )

        return Response(
            {
                "role": user_role(request.user),
                "total": total,
                "pending": pending,
                "resolved": resolved,
                "verified": verified,
                "rejected": rejected,
                "resolution_rate": _resolution_rate(resolved, total),
                "by_status": by_status,
                "by_category": by_category,
                "by_priority": by_priority,
                "trend": trend,
                "trend_days": days,
                "generated_at": timezone.now().isoformat(),
            }
        )


class DepartmentPerformanceView(APIView):
    """Per-department workload and resolution performance."""

    permission_classes = [IsAuthorityOrAdmin]

    def get(self, request):
        role = user_role(request.user)
        departments = Department.objects.annotate(
            officers_total=Count(
                "officers",
                filter=Q(officers__role=Role.AUTHORITY, officers__is_active=True),
                distinct=True,
            )
        ).order_by("name")
        if role == Role.AUTHORITY:
            if request.user.department_id:
                departments = departments.filter(pk=request.user.department_id)
            else:
                departments = departments.none()

        scoped = visible_complaints(request.user)
        results = []
        for department in departments:
            dept_complaints = scoped.filter(department=department)
            counts = {
                row["status"]: row["count"]
                for row in dept_complaints.order_by().values("status").annotate(count=Count("id"))
            }
            total = sum(counts.values())
            resolved = counts.get(Status.RESOLVED, 0) + counts.get(Status.VERIFIED, 0)
            rejected = counts.get(Status.REJECTED, 0)
            pending = total - resolved - rejected

            durations = [
                (resolved_at - created_at).total_seconds() / 3600.0
                for created_at, resolved_at in dept_complaints.filter(
                    resolved_at__isnull=False
                ).values_list("created_at", "resolved_at")
            ]
            avg_hours = round(sum(durations) / len(durations), 1) if durations else None

            results.append(
                {
                    "id": department.id,
                    "name": department.name,
                    "code": department.code,
                    "is_active": department.is_active,
                    "officers_count": department.officers_total,
                    "total": total,
                    "pending": pending,
                    "resolved": resolved,
                    "verified": counts.get(Status.VERIFIED, 0),
                    "rejected": rejected,
                    "resolution_rate": _resolution_rate(resolved, total),
                    "avg_resolution_hours": avg_hours,
                }
            )

        results.sort(key=lambda item: (-item["total"], item["name"]))
        return Response({"count": len(results), "results": results})


class AreaStatsView(APIView):
    """Area-wise complaint statistics for authority and admin users."""

    permission_classes = [IsAuthorityOrAdmin]

    def get(self, request):
        queryset = visible_complaints(request.user)
        rows = (
            queryset.order_by()
            .values("area")
            .annotate(
                total=Count("id"),
                pending=Count(
                    "id", filter=~Q(status__in=[*RESOLVED_STATUSES, Status.REJECTED])
                ),
                resolved=Count("id", filter=Q(status__in=RESOLVED_STATUSES)),
                rejected=Count("id", filter=Q(status=Status.REJECTED)),
            )
        )
        merged = {}
        for row in rows:
            area = (row["area"] or "").strip() or "Unspecified"
            entry = merged.setdefault(
                area,
                {"area": area, "total": 0, "pending": 0, "resolved": 0, "rejected": 0},
            )
            entry["total"] += row["total"]
            entry["pending"] += row["pending"]
            entry["resolved"] += row["resolved"]
            entry["rejected"] += row["rejected"]

        results = []
        for entry in merged.values():
            entry["resolution_rate"] = _resolution_rate(entry["resolved"], entry["total"])
            results.append(entry)
        results.sort(key=lambda item: (-item["total"], item["area"]))
        return Response({"count": len(results), "results": results})


class PublicStatsView(APIView):
    """Public, non-sensitive platform impact numbers for the landing page."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        queryset = Complaint.objects.exclude(status=Status.REJECTED)
        total = queryset.count()
        resolved = queryset.filter(status__in=RESOLVED_STATUSES).count()
        areas = (
            queryset.exclude(area="")
            .order_by()
            .values("area")
            .distinct()
            .count()
        )
        return Response(
            {
                "total_complaints": total,
                "resolved_complaints": resolved,
                "resolution_rate": _resolution_rate(resolved, total),
                "areas_covered": areas,
                "active_categories": Category.objects.filter(is_active=True).count(),
                "active_departments": Department.objects.filter(is_active=True).count(),
            }
        )

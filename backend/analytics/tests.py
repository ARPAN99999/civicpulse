from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from complaints.models import Category, Complaint, Status
from config.test_utils import auth_client, make_admin, make_user
from departments.models import Department


class AnalyticsAPITests(TestCase):
    def setUp(self):
        self.roads = Department.objects.create(name="Roads", code="ROADS")
        self.water = Department.objects.create(name="Water", code="WATER")
        self.admin = make_admin()
        self.citizen = make_user("citizen@example.com")
        self.other_citizen = make_user("other@example.com")
        self.roads_officer = make_user(
            "roads.officer@example.com", role="AUTHORITY", department=self.roads
        )
        self.water_officer = make_user(
            "water.officer@example.com", role="AUTHORITY", department=self.water
        )
        self.roads_cat = Category.objects.get(slug="roads-potholes")
        self.water_cat = Category.objects.get(slug="water-supply")
        now = timezone.now()

        def make(citizen, category, **overrides):
            defaults = {
                "citizen": citizen,
                "category": category,
                "title": "Analytics test complaint",
                "description": "A sufficiently long description for analytics testing.",
                "address": "Somewhere",
                "area": "Central",
                "latitude": 12.97,
                "longitude": 77.59,
            }
            defaults.update(overrides)
            return Complaint.objects.create(**defaults)

        self.c1 = make(
            self.citizen,
            self.roads_cat,
            status=Status.RESOLVED,
            department=self.roads,
            assigned_officer=self.roads_officer,
            area="Central",
            resolved_at=now - timedelta(hours=2),
            created_at=now - timedelta(hours=6),
        )
        self.c2 = make(
            self.citizen,
            self.roads_cat,
            status=Status.SUBMITTED,
            area="Central",
            created_at=now - timedelta(hours=1),
        )
        self.c3 = make(
            self.other_citizen,
            self.water_cat,
            status=Status.IN_PROGRESS,
            department=self.water,
            assigned_officer=self.water_officer,
            area="North",
        )
        self.c4 = make(
            self.other_citizen,
            self.water_cat,
            status=Status.REJECTED,
            area="",
        )
        # Force created_at values (auto_now_add ignores them on create).
        Complaint.objects.filter(pk=self.c1.pk).update(created_at=now - timedelta(hours=6))
        Complaint.objects.filter(pk=self.c2.pk).update(created_at=now - timedelta(hours=1))
        Complaint.objects.filter(pk=self.c3.pk).update(created_at=now - timedelta(days=40))

    def test_overview_requires_authentication(self):
        self.assertEqual(APIClient().get("/api/analytics/overview/").status_code, 401)

    def test_citizen_overview_only_counts_own_complaints(self):
        response = auth_client(self.citizen).get("/api/analytics/overview/")
        self.assertEqual(response.status_code, 200)
        data = response.data
        self.assertEqual(data["role"], "CITIZEN")
        self.assertEqual(data["total"], 2)
        self.assertEqual(data["resolved"], 1)
        self.assertEqual(data["pending"], 1)
        self.assertEqual(data["rejected"], 0)
        self.assertEqual(data["resolution_rate"], 50.0)
        self.assertEqual(len(data["trend"]), 30)
        self.assertEqual(len(data["by_status"]), len(Status.choices))
        self.assertEqual(sum(row["count"] for row in data["by_category"]), 2)
        self.assertEqual(sum(row["created"] for row in data["trend"]), 2)
        self.assertEqual(sum(row["resolved"] for row in data["trend"]), 1)

    def test_admin_overview_counts_everything_and_respects_days(self):
        response = auth_client(self.admin).get("/api/analytics/overview/?days=90")
        self.assertEqual(response.status_code, 200)
        data = response.data
        self.assertEqual(data["total"], 4)
        self.assertEqual(data["pending"], 2)
        self.assertEqual(data["resolved"], 1)
        self.assertEqual(data["rejected"], 1)
        self.assertEqual(data["resolution_rate"], 25.0)
        self.assertEqual(len(data["trend"]), 90)
        self.assertEqual(sum(row["created"] for row in data["trend"]), 4)

        clamped = auth_client(self.admin).get("/api/analytics/overview/?days=abc")
        self.assertEqual(clamped.data["trend_days"], 30)

    def test_department_performance_is_scoped(self):
        self.assertEqual(
            APIClient().get("/api/analytics/departments/").status_code, 401
        )
        citizen = auth_client(self.citizen).get("/api/analytics/departments/")
        self.assertEqual(citizen.status_code, 403)

        admin = auth_client(self.admin).get("/api/analytics/departments/")
        self.assertEqual(admin.status_code, 200)
        by_code = {row["code"]: row for row in admin.data["results"]}
        self.assertEqual(by_code["ROADS"]["total"], 1)
        self.assertEqual(by_code["ROADS"]["resolved"], 1)
        self.assertEqual(by_code["ROADS"]["officers_count"], 1)
        self.assertEqual(by_code["ROADS"]["resolution_rate"], 100.0)
        self.assertEqual(by_code["ROADS"]["avg_resolution_hours"], 4.0)
        self.assertEqual(by_code["WATER"]["total"], 1)
        self.assertEqual(by_code["WATER"]["pending"], 1)
        self.assertIsNone(by_code["WATER"]["avg_resolution_hours"])

        officer = auth_client(self.water_officer).get("/api/analytics/departments/")
        self.assertEqual(officer.status_code, 200)
        self.assertEqual([row["code"] for row in officer.data["results"]], ["WATER"])

    def test_area_stats(self):
        self.assertEqual(APIClient().get("/api/analytics/areas/").status_code, 401)
        self.assertEqual(
            auth_client(self.citizen).get("/api/analytics/areas/").status_code, 403
        )
        admin = auth_client(self.admin).get("/api/analytics/areas/")
        self.assertEqual(admin.status_code, 200)
        by_area = {row["area"]: row for row in admin.data["results"]}
        self.assertEqual(by_area["Central"]["total"], 2)
        self.assertEqual(by_area["Central"]["resolved"], 1)
        self.assertEqual(by_area["Central"]["pending"], 1)
        self.assertEqual(by_area["North"]["pending"], 1)
        self.assertEqual(by_area["Unspecified"]["rejected"], 1)
        self.assertEqual(admin.data["results"][0]["area"], "Central")

        officer = auth_client(self.roads_officer).get("/api/analytics/areas/")
        self.assertEqual(
            [row["area"] for row in officer.data["results"]], ["Central"]
        )

    def test_public_stats_are_public_and_exclude_rejected(self):
        response = APIClient().get("/api/public/stats/")
        self.assertEqual(response.status_code, 200)
        data = response.data
        self.assertEqual(data["total_complaints"], 3)
        self.assertEqual(data["resolved_complaints"], 1)
        self.assertEqual(data["resolution_rate"], 33.3)
        areas = {"Central", "North"}
        self.assertEqual(data["areas_covered"], len(areas))
        self.assertGreaterEqual(data["active_categories"], 10)
        self.assertEqual(data["active_departments"], 2)

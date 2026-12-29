from django.test import TestCase
from rest_framework.test import APIClient

from config.test_utils import auth_client, make_admin, make_user
from complaints.models import Category, Complaint

from .models import Department


class DepartmentAPITests(TestCase):
    def setUp(self):
        self.department = Department.objects.create(
            name="Roads & Infrastructure",
            code="ROADS",
            description="Road maintenance",
            contact_email="roads@city.example",
        )
        self.admin = make_admin()
        self.citizen = make_user("citizen@example.com")
        self.officer = make_user(
            "officer@example.com", role="AUTHORITY", department=self.department
        )

    def test_unauthenticated_access_is_rejected(self):
        client = APIClient()
        self.assertEqual(client.get("/api/departments/").status_code, 401)
        self.assertEqual(
            client.post(
                "/api/departments/", {"name": "Water", "code": "WATER"}, format="json"
            ).status_code,
            401,
        )

    def test_authenticated_users_can_list_and_retrieve(self):
        for user in (self.citizen, self.officer):
            client = auth_client(user)
            listing = client.get("/api/departments/")
            self.assertEqual(listing.status_code, 200)
            self.assertEqual(listing.data["count"], 1)
            self.assertEqual(listing.data["results"][0]["officers_count"], 1)
            detail = client.get(f"/api/departments/{self.department.id}/")
            self.assertEqual(detail.status_code, 200)
            self.assertEqual(detail.data["code"], "ROADS")

    def test_only_admin_can_create_update_delete_departments(self):
        payload = {"name": "Water Supply", "code": "water", "description": "Water"}
        for user in (self.citizen, self.officer):
            client = auth_client(user)
            self.assertEqual(
                client.post("/api/departments/", payload, format="json").status_code, 403
            )
            self.assertEqual(
                client.patch(
                    f"/api/departments/{self.department.id}/",
                    {"description": "Hacked"},
                    format="json",
                ).status_code,
                403,
            )
            self.assertEqual(
                client.delete(f"/api/departments/{self.department.id}/").status_code, 403
            )

        admin = auth_client(self.admin)
        created = admin.post("/api/departments/", payload, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data["code"], "WATER")

        updated = admin.patch(
            f"/api/departments/{created.data['id']}/",
            {"description": "Updated", "is_active": False},
            format="json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data["description"], "Updated")
        self.assertFalse(updated.data["is_active"])

        deleted = admin.delete(f"/api/departments/{created.data['id']}/")
        self.assertEqual(deleted.status_code, 204)
        self.assertFalse(Department.objects.filter(code="WATER").exists())

    def test_duplicate_name_or_code_and_invalid_code_are_rejected(self):
        admin = auth_client(self.admin)
        duplicate_name = admin.post(
            "/api/departments/", {"name": "roads & infrastructure", "code": "NEW"}, format="json"
        )
        self.assertEqual(duplicate_name.status_code, 400)
        self.assertIn("name", duplicate_name.data)

        duplicate_code = admin.post(
            "/api/departments/", {"name": "Another", "code": "roads"}, format="json"
        )
        self.assertEqual(duplicate_code.status_code, 400)
        self.assertIn("code", duplicate_code.data)

        bad_code = admin.post(
            "/api/departments/", {"name": "Bad Code", "code": "bad code!"}, format="json"
        )
        self.assertEqual(bad_code.status_code, 400)
        self.assertIn("code", bad_code.data)

    def test_filters_and_search(self):
        Department.objects.create(name="Parks", code="PARKS")
        admin = auth_client(self.admin)
        search = admin.get("/api/departments/?search=parks")
        self.assertEqual(search.data["count"], 1)
        self.assertEqual(search.data["results"][0]["code"], "PARKS")

        inactive = admin.get("/api/departments/?is_active=false")
        self.assertEqual(inactive.data["count"], 0)

    def test_department_referenced_by_complaint_cannot_be_deleted(self):
        category = Category.objects.get(slug="roads-potholes")
        Complaint.objects.create(
            citizen=self.citizen,
            category=category,
            title="Large pothole on Main Street",
            description="A very large pothole is damaging vehicles near the junction.",
            address="Main Street",
            latitude=22.5726,
            longitude=88.3639,
            department=self.department,
        )
        admin = auth_client(self.admin)
        response = admin.delete(f"/api/departments/{self.department.id}/")
        self.assertEqual(response.status_code, 400)
        self.assertTrue(Department.objects.filter(pk=self.department.pk).exists())

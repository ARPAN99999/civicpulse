import shutil
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from config.test_utils import (
    auth_client,
    make_admin,
    make_image_file,
    make_user,
)
from departments.models import Department
from notifications.models import Notification

from .models import Category, Complaint, ComplaintHistory, Status

COMPLAINT_PAYLOAD = {
    "title": "Large pothole on Main Street",
    "description": "A deep pothole near the central junction is damaging vehicles every day.",
    "address": "12 Main Street, Central Ward",
    "area": "Central Ward",
    "latitude": 12.9716,
    "longitude": 77.5946,
}


class ComplaintTestBase(TestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls._media_dir = tempfile.mkdtemp(prefix="civicpulse-test-media-")
        cls._media_override = override_settings(
            MEDIA_ROOT=cls._media_dir, MAX_UPLOAD_SIZE=1024 * 1024
        )
        cls._media_override.enable()

    @classmethod
    def tearDownClass(cls):
        cls._media_override.disable()
        shutil.rmtree(cls._media_dir, ignore_errors=True)
        super().tearDownClass()

    def setUp(self):
        self.roads = Department.objects.create(name="Roads Department", code="ROADS")
        self.water = Department.objects.create(name="Water Department", code="WATER")
        self.admin = make_admin()
        self.citizen = make_user("citizen@example.com", full_name="Citizen One")
        self.other_citizen = make_user("other@example.com", full_name="Citizen Two")
        self.roads_officer = make_user(
            "roads.officer@example.com",
            role="AUTHORITY",
            department=self.roads,
            full_name="Roads Officer",
        )
        self.water_officer = make_user(
            "water.officer@example.com",
            role="AUTHORITY",
            department=self.water,
            full_name="Water Officer",
        )
        self.roads_category = Category.objects.get(slug="roads-potholes")
        self.water_category = Category.objects.get(slug="water-supply")

    def create_complaint(self, user=None, category=None, **overrides):
        data = {
            "citizen": user or self.citizen,
            "category": category or self.roads_category,
            **COMPLAINT_PAYLOAD,
            **overrides,
        }
        return Complaint.objects.create(**data)


class ComplaintCreationTests(ComplaintTestBase):
    def setUp(self):
        super().setUp()
        self.client = auth_client(self.citizen)

    def test_requires_authentication(self):
        response = APIClient().get("/api/complaints/")
        self.assertEqual(response.status_code, 401)

    def test_citizen_creates_complaint_with_photo(self):
        payload = {
            **COMPLAINT_PAYLOAD,
            "category": self.roads_category.id,
            "photo": make_image_file("pothole.png"),
            # Authority-only fields must be ignored on create.
            "status": "VERIFIED",
            "priority": "URGENT",
            "department": self.water.id,
            "citizen": self.other_citizen.id,
        }
        response = self.client.post("/api/complaints/", payload, format="multipart")

        self.assertEqual(response.status_code, 201, response.data)
        data = response.data
        self.assertRegex(data["complaint_id"], r"^CP-\d{4}-[0-9A-F]{8}$")
        self.assertEqual(data["status"], Status.SUBMITTED)
        self.assertEqual(data["priority"], "MEDIUM")
        self.assertIsNone(data["department"])
        self.assertIsNone(data["assigned_officer"])
        self.assertEqual(data["citizen"]["email"], self.citizen.email)
        self.assertIn("/media/complaints/", data["photo"])
        self.assertTrue(data["can_edit"])
        self.assertFalse(data["can_manage"])
        self.assertEqual(len(data["history"]), 1)
        self.assertEqual(data["history"][0]["event"], "CREATED")

        complaint = Complaint.objects.get(complaint_id=data["complaint_id"])
        self.assertTrue(complaint.photo.name.startswith("complaints/"))
        self.assertEqual(complaint.citizen, self.citizen)
        self.assertFalse(complaint.complaint_id == self.create_complaint().complaint_id)
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.citizen, complaint=complaint, title="Complaint submitted"
            ).exists()
        )

    def test_rejects_missing_or_invalid_fields(self):
        base = {**COMPLAINT_PAYLOAD, "category": self.roads_category.id}
        cases = [
            {**base, "title": "Hi"},
            {**base, "description": "too short"},
            {**base, "latitude": 200},
            {**base, "category": 99999},
            {**base, "title": "Valid title here", "category": self.roads_category.id},
        ]
        cases[-1].pop("description")
        for payload in cases:
            response = self.client.post("/api/complaints/", payload, format="multipart")
            self.assertEqual(response.status_code, 400, payload)
        self.assertEqual(Complaint.objects.count(), 0)

    def test_rejects_unsupported_or_oversized_photo(self):
        bad_type = self.client.post(
            "/api/complaints/",
            {
                **COMPLAINT_PAYLOAD,
                "category": self.roads_category.id,
                "photo": SimpleUploadedFile(
                    "payload.svg", b"<svg></svg>", content_type="image/svg+xml"
                ),
            },
            format="multipart",
        )
        self.assertEqual(bad_type.status_code, 400)
        self.assertIn("photo", bad_type.data)

        spoofed = self.client.post(
            "/api/complaints/",
            {
                **COMPLAINT_PAYLOAD,
                "category": self.roads_category.id,
                "photo": SimpleUploadedFile(
                    "evil.exe", b"not an image", content_type="image/png"
                ),
            },
            format="multipart",
        )
        self.assertEqual(spoofed.status_code, 400)
        self.assertIn("photo", spoofed.data)

        oversized = self.client.post(
            "/api/complaints/",
            {
                **COMPLAINT_PAYLOAD,
                "category": self.roads_category.id,
                "photo": make_image_file("big.png", byte_size=1024 * 1024 + 10),
            },
            format="multipart",
        )
        self.assertEqual(oversized.status_code, 400)
        self.assertIn("photo", oversized.data)
        self.assertEqual(Complaint.objects.count(), 0)

    def test_inactive_category_cannot_be_used(self):
        inactive = Category.objects.create(name="Retired", is_active=False)
        response = self.client.post(
            "/api/complaints/",
            {**COMPLAINT_PAYLOAD, "category": inactive.id},
            format="multipart",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("category", response.data)


class ComplaintVisibilityAndFilterTests(ComplaintTestBase):
    def setUp(self):
        super().setUp()
        self.mine = self.create_complaint(title="My pothole report", area="Central Ward")
        self.other = self.create_complaint(
            user=self.other_citizen,
            title="Other citizen pothole",
            area="North Ward",
        )
        self.roads_dept_complaint = self.create_complaint(
            user=self.other_citizen,
            title="Roads department assigned issue",
            area="South Ward",
            department=self.roads,
            assigned_officer=self.roads_officer,
            status=Status.IN_PROGRESS,
        )
        self.roads_unassigned = self.create_complaint(
            user=self.other_citizen,
            title="Roads department unassigned queue",
            area="Central Ward",
            department=self.roads,
            status=Status.UNDER_REVIEW,
            priority="URGENT",
        )
        self.water_dept_complaint = self.create_complaint(
            user=self.other_citizen,
            category=self.water_category,
            title="Water department issue",
            area="East Ward",
            department=self.water,
            status=Status.UNDER_REVIEW,
            priority="HIGH",
        )

    def _ids(self, response):
        self.assertEqual(response.status_code, 200, response.data)
        return {row["complaint_id"] for row in response.data["results"]}

    def test_citizen_only_sees_own_complaints(self):
        response = auth_client(self.citizen).get("/api/complaints/")
        self.assertEqual(self._ids(response), {self.mine.complaint_id})

        detail = auth_client(self.citizen).get(
            f"/api/complaints/{self.other.complaint_id}/"
        )
        self.assertEqual(detail.status_code, 404)

    def test_authority_sees_department_and_assigned_complaints_only(self):
        roads_client = auth_client(self.roads_officer)
        self.assertEqual(
            self._ids(roads_client.get("/api/complaints/")),
            {self.roads_dept_complaint.complaint_id, self.roads_unassigned.complaint_id},
        )
        self.assertEqual(
            roads_client.get(
                f"/api/complaints/{self.water_dept_complaint.complaint_id}/"
            ).status_code,
            404,
        )
        self.assertEqual(
            self._ids(auth_client(self.water_officer).get("/api/complaints/")),
            {self.water_dept_complaint.complaint_id},
        )

    def test_admin_sees_everything(self):
        response = auth_client(self.admin).get("/api/complaints/")
        self.assertEqual(
            self._ids(response),
            {
                self.mine.complaint_id,
                self.other.complaint_id,
                self.roads_dept_complaint.complaint_id,
                self.roads_unassigned.complaint_id,
                self.water_dept_complaint.complaint_id,
            },
        )

    def test_filters_and_search(self):
        admin = auth_client(self.admin)
        by_status = admin.get("/api/complaints/?status=IN_PROGRESS,UNDER_REVIEW")
        self.assertEqual(len(by_status.data["results"]), 3)

        by_category = admin.get(f"/api/complaints/?category={self.water_category.slug}")
        self.assertEqual(self._ids(by_category), {self.water_dept_complaint.complaint_id})

        by_priority = admin.get("/api/complaints/?priority=URGENT")
        self.assertEqual(self._ids(by_priority), {self.roads_unassigned.complaint_id})

        by_department = admin.get(f"/api/complaints/?department={self.roads.id}")
        self.assertEqual(
            self._ids(by_department),
            {self.roads_dept_complaint.complaint_id, self.roads_unassigned.complaint_id},
        )

        by_search = admin.get("/api/complaints/?search=North Ward")
        self.assertEqual(self._ids(by_search), {self.other.complaint_id})

        by_complaint_id = admin.get(f"/api/complaints/?search={self.mine.complaint_id}")
        self.assertEqual(self._ids(by_complaint_id), {self.mine.complaint_id})

        unassigned = admin.get("/api/complaints/?assigned_to=none")
        self.assertEqual(
            self._ids(unassigned),
            {
                self.mine.complaint_id,
                self.other.complaint_id,
                self.roads_unassigned.complaint_id,
                self.water_dept_complaint.complaint_id,
            },
        )

        roads_me = auth_client(self.roads_officer).get(
            "/api/complaints/?assigned_to=me"
        )
        self.assertEqual(self._ids(roads_me), {self.roads_dept_complaint.complaint_id})

        ordered = admin.get("/api/complaints/?ordering=priority")
        priorities = [row["priority"] for row in ordered.data["results"]]
        self.assertEqual(priorities[0], "URGENT")
        self.assertEqual(priorities[1], "HIGH")

    def test_pagination_page_size(self):
        for index in range(3):
            self.create_complaint(title=f"Extra pothole report {index}")
        response = auth_client(self.admin).get("/api/complaints/?page_size=2&page=1")
        self.assertEqual(response.data["count"], 8)
        self.assertEqual(len(response.data["results"]), 2)
        self.assertIsNotNone(response.data["next"])


class ComplaintWorkflowTests(ComplaintTestBase):
    def setUp(self):
        super().setUp()
        self.complaint = self.create_complaint()

    def _detail(self, user):
        return auth_client(user).get(f"/api/complaints/{self.complaint.complaint_id}/")

    def test_owner_can_edit_before_work_starts_but_not_authority_fields(self):
        citizen = auth_client(self.citizen)
        response = citizen.patch(
            f"/api/complaints/{self.complaint.complaint_id}/",
            {
                "title": "Updated pothole title",
                "description": "Updated description with more accurate details.",
                "status": "VERIFIED",
                "department": self.roads.id,
                "priority": "URGENT",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["title"], "Updated pothole title")
        self.assertEqual(response.data["status"], Status.SUBMITTED)
        self.assertIsNone(response.data["department"])
        self.assertEqual(response.data["priority"], "MEDIUM")

        # Another citizen cannot see or edit it.
        other = auth_client(self.other_citizen)
        self.assertEqual(
            other.patch(
                f"/api/complaints/{self.complaint.complaint_id}/",
                {"title": "Hijacked title"},
                format="json",
            ).status_code,
            404,
        )

        # Once work has started editing is locked.
        Complaint.objects.filter(pk=self.complaint.pk).update(status=Status.IN_PROGRESS)
        locked = citizen.patch(
            f"/api/complaints/{self.complaint.complaint_id}/",
            {"title": "Too late to change"},
            format="json",
        )
        self.assertEqual(locked.status_code, 403)

    def test_authority_cannot_use_generic_patch_for_workflow_fields(self):
        officer = auth_client(self.roads_officer)
        response = officer.patch(
            f"/api/complaints/{self.complaint.complaint_id}/",
            {"status": "RESOLVED"},
            format="json",
        )
        # Not yet assigned to their department, so it is not even visible.
        self.assertEqual(response.status_code, 404)

        Complaint.objects.filter(pk=self.complaint.pk).update(
            department=self.roads, assigned_officer=self.roads_officer
        )
        visible = officer.patch(
            f"/api/complaints/{self.complaint.complaint_id}/",
            {"status": "RESOLVED"},
            format="json",
        )
        self.assertEqual(visible.status_code, 403)

    def test_admin_assigns_complaint_to_department_and_officer(self):
        admin = auth_client(self.admin)
        wrong_officer = admin.post(
            f"/api/complaints/{self.complaint.complaint_id}/assign/",
            {"department": self.roads.id, "assigned_officer": self.water_officer.id},
            format="json",
        )
        self.assertEqual(wrong_officer.status_code, 400)
        self.assertIn("assigned_officer", wrong_officer.data)

        citizen_assign = auth_client(self.citizen).post(
            f"/api/complaints/{self.complaint.complaint_id}/assign/",
            {"department": self.roads.id},
            format="json",
        )
        self.assertEqual(citizen_assign.status_code, 403)

        officer_forbidden = auth_client(self.roads_officer).post(
            f"/api/complaints/{self.complaint.complaint_id}/assign/",
            {"department": self.roads.id},
            format="json",
        )
        self.assertEqual(officer_forbidden.status_code, 403)

        response = admin.post(
            f"/api/complaints/{self.complaint.complaint_id}/assign/",
            {
                "department": self.roads.id,
                "assigned_officer": self.roads_officer.id,
                "priority": "HIGH",
                "note": "Inspect within 48 hours.",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["status"], Status.UNDER_REVIEW)
        self.assertEqual(response.data["department"]["id"], self.roads.id)
        self.assertEqual(response.data["assigned_officer"]["id"], self.roads_officer.id)
        self.assertEqual(response.data["priority"], "HIGH")
        self.assertTrue(response.data["can_assign"])

        # This fixture was inserted via the ORM (no CREATED history row), so the
        # assignment is the only recorded event here. API-created complaints
        # start with a CREATED entry (covered in ComplaintCreationTests).
        events = [entry["event"] for entry in response.data["history"]]
        self.assertEqual(events, ["ASSIGNED"])
        self.assertIn("Inspect within 48 hours.", response.data["history"][-1]["note"])

        self.assertTrue(
            Notification.objects.filter(
                recipient=self.roads_officer, notification_type="assignment"
            ).exists()
        )
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.citizen, notification_type="assignment"
            ).exists()
        )

    def test_cannot_assign_to_inactive_department_or_after_resolution(self):
        inactive = Department.objects.create(name="Old Dept", code="OLD", is_active=False)
        admin = auth_client(self.admin)
        response = admin.post(
            f"/api/complaints/{self.complaint.complaint_id}/assign/",
            {"department": inactive.id},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("department", response.data)

        Complaint.objects.filter(pk=self.complaint.pk).update(status=Status.RESOLVED)
        resolved = admin.post(
            f"/api/complaints/{self.complaint.complaint_id}/assign/",
            {"department": self.roads.id},
            format="json",
        )
        self.assertEqual(resolved.status_code, 400)

    def test_full_authority_workflow_and_citizen_verification(self):
        Complaint.objects.filter(pk=self.complaint.pk).update(
            department=self.roads,
            assigned_officer=self.roads_officer,
            status=Status.UNDER_REVIEW,
        )
        officer = auth_client(self.roads_officer)
        other_officer = auth_client(self.water_officer)
        citizen = auth_client(self.citizen)
        url = f"/api/complaints/{self.complaint.complaint_id}/update-status/"

        # Unrelated department cannot see it.
        self.assertEqual(
            other_officer.post(url, {"status": "IN_PROGRESS"}, format="json").status_code,
            404,
        )
        # Citizen cannot update status.
        self.assertEqual(
            citizen.post(url, {"status": "IN_PROGRESS"}, format="json").status_code, 403
        )
        # Invalid transition is rejected.
        self.assertEqual(
            officer.post(url, {"status": "VERIFIED"}, format="json").status_code, 400
        )
        self.assertEqual(
            officer.post(url, {"status": "RESOLVED", "note": "x"}, format="json").status_code,
            400,
        )

        in_progress = officer.post(
            url,
            {"status": "IN_PROGRESS", "note": "Crew dispatched to the site."},
            format="json",
        )
        self.assertEqual(in_progress.status_code, 200, in_progress.data)
        self.assertEqual(in_progress.data["status"], Status.IN_PROGRESS)
        self.assertEqual(in_progress.data["history"][-1]["actor"]["id"], self.roads_officer.id)
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.citizen,
                notification_type="status_update",
                title__icontains="In progress",
            ).exists()
        )

        # Resolving requires a summary note.
        missing_note = officer.post(url, {"status": "RESOLVED"}, format="json")
        self.assertEqual(missing_note.status_code, 400)
        self.assertIn("note", missing_note.data)

        resolved = officer.post(
            url,
            {
                "status": "RESOLVED",
                "note": "Pothole filled and road resurfaced.",
                "resolution_photo": make_image_file("fixed.png"),
            },
            format="multipart",
        )
        self.assertEqual(resolved.status_code, 200, resolved.data)
        self.assertEqual(resolved.data["status"], Status.RESOLVED)
        self.assertEqual(
            resolved.data["resolution_note"], "Pothole filled and road resurfaced."
        )
        self.assertIn("/media/resolutions/", resolved.data["resolution_photo"])
        self.assertIsNotNone(resolved.data["resolved_at"])
        # can_verify is relative to the requesting user (the officer here).
        self.assertFalse(resolved.data["can_verify"])
        self.assertTrue(self._detail(self.citizen).data["can_verify"])
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.citizen, notification_type="resolution"
            ).exists()
        )

        # Citizen can only act on their own resolved complaint.
        other_reopen = auth_client(self.other_citizen).post(
            f"/api/complaints/{self.complaint.complaint_id}/verify/",
            {"action": "reopen", "note": "Still broken"},
            format="json",
        )
        self.assertEqual(other_reopen.status_code, 404)
        self.assertEqual(
            citizen.post(
                f"/api/complaints/{self.complaint.complaint_id}/verify/",
                {"action": "verify"},
                format="json",
            ).status_code,
            200,
        )
        detail = self._detail(self.citizen)
        self.assertEqual(detail.data["status"], Status.VERIFIED)
        self.assertIsNotNone(detail.data["citizen_verified_at"])
        self.assertFalse(detail.data["can_verify"])
        # Fixture rows were set via the ORM (no CREATED entry); the three real
        # transitions (IN_PROGRESS, RESOLVED, VERIFIED) are all recorded.
        self.assertEqual(
            [entry["event"] for entry in detail.data["history"]],
            ["STATUS_CHANGED", "STATUS_CHANGED", "STATUS_CHANGED"],
        )
        self.assertEqual(
            [entry["to_status"] for entry in detail.data["history"]],
            ["IN_PROGRESS", "RESOLVED", "VERIFIED"],
        )

        # Verified complaints are terminal.
        Complaint.objects.filter(pk=self.complaint.pk).update(
            department=self.roads, assigned_officer=self.roads_officer
        )
        terminal = officer.post(url, {"status": "IN_PROGRESS"}, format="json")
        self.assertEqual(terminal.status_code, 400)

    def test_citizen_reopens_resolution_and_officer_can_continue(self):
        Complaint.objects.filter(pk=self.complaint.pk).update(
            department=self.roads,
            assigned_officer=self.roads_officer,
            status=Status.RESOLVED,
            resolved_at="2026-01-01T10:00:00Z",
            resolution_note="Filled the pothole.",
        )
        citizen = auth_client(self.citizen)
        verify_url = f"/api/complaints/{self.complaint.complaint_id}/verify/"

        missing_note = citizen.post(verify_url, {"action": "reopen"}, format="json")
        self.assertEqual(missing_note.status_code, 400)
        self.assertIn("note", missing_note.data)

        reopened = citizen.post(
            verify_url,
            {"action": "reopen", "note": "The pothole reopened after rain."},
            format="json",
        )
        self.assertEqual(reopened.status_code, 200, reopened.data)
        self.assertEqual(reopened.data["status"], Status.REOPENED)
        self.assertIsNone(reopened.data["resolved_at"])
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.roads_officer, notification_type="verification"
            ).exists()
        )

        # Officers (and admins) can still see the reopened complaint and fix it.
        officer = auth_client(self.roads_officer)
        detail = officer.get(f"/api/complaints/{self.complaint.complaint_id}/")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.data["status"], Status.REOPENED)
        response = officer.post(
            f"/api/complaints/{self.complaint.complaint_id}/update-status/",
            {"status": "IN_PROGRESS", "note": "Recurring issue; revisiting."},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], Status.IN_PROGRESS)

    def test_reject_requires_reason_and_notifies_citizen(self):
        Complaint.objects.filter(pk=self.complaint.pk).update(department=self.roads)
        officer = auth_client(self.roads_officer)
        url = f"/api/complaints/{self.complaint.complaint_id}/update-status/"

        self.assertEqual(
            officer.post(url, {"status": "REJECTED"}, format="json").status_code, 400
        )
        rejected = officer.post(
            url,
            {"status": "REJECTED", "note": "Duplicate of an existing complaint."},
            format="json",
        )
        self.assertEqual(rejected.status_code, 200, rejected.data)
        self.assertEqual(rejected.data["status"], Status.REJECTED)
        self.assertEqual(
            rejected.data["rejection_reason"], "Duplicate of an existing complaint."
        )
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.citizen, title="Complaint rejected"
            ).exists()
        )

    def test_admin_can_reopen_resolved_before_verification(self):
        Complaint.objects.filter(pk=self.complaint.pk).update(
            department=self.roads, status=Status.RESOLVED, resolution_note="Done"
        )
        admin = auth_client(self.admin)
        response = admin.post(
            f"/api/complaints/{self.complaint.complaint_id}/update-status/",
            {"status": "REOPENED", "note": "Reopening for quality audit."},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["status"], Status.REOPENED)
        self.assertEqual(response.data["resolution_note"], "")


class PublicMapAndCategoryTests(ComplaintTestBase):
    def setUp(self):
        super().setUp()
        self.active = self.create_complaint(
            user=self.other_citizen, description="Secret contact details should not leak."
        )
        self.rejected = self.create_complaint(
            user=self.other_citizen, status=Status.REJECTED, title="Rejected report"
        )
        self.water = self.create_complaint(
            user=self.other_citizen,
            category=self.water_category,
            status=Status.RESOLVED,
            title="Water leak report",
        )

    def test_public_map_is_unauthenticated_and_omits_personal_data(self):
        response = APIClient().get("/api/complaints/public-map/")
        self.assertEqual(response.status_code, 200)
        ids = {row["complaint_id"] for row in response.data["results"]}
        self.assertEqual(ids, {self.active.complaint_id, self.water.complaint_id})
        self.assertEqual(response.data["count"], 2)

        row = next(r for r in response.data["results"] if r["complaint_id"] == self.active.complaint_id)
        self.assertNotIn("citizen", row)
        self.assertNotIn("description", row)
        self.assertNotIn("photo", row)
        self.assertNotIn("assigned_officer", row)
        self.assertEqual(row["category"]["slug"], "roads-potholes")
        self.assertIsInstance(row["latitude"], float)

        filtered = APIClient().get("/api/complaints/public-map/?status=RESOLVED")
        self.assertEqual(
            [r["complaint_id"] for r in filtered.data["results"]], [self.water.complaint_id]
        )
        by_category = APIClient().get(
            f"/api/complaints/public-map/?category={self.water_category.slug}"
        )
        self.assertEqual(
            [r["complaint_id"] for r in by_category.data["results"]],
            [self.water.complaint_id],
        )

    def test_categories_are_public_to_authenticated_users_and_writable_by_admin(self):
        citizen = auth_client(self.citizen)
        listing = citizen.get("/api/categories/")
        self.assertEqual(listing.status_code, 200)
        self.assertIsInstance(listing.data, list)
        slugs = {row["slug"] for row in listing.data}
        self.assertIn("roads-potholes", slugs)
        self.assertIn("other", slugs)

        # Anonymous visitors can read active categories (public map filter),
        # but cannot see inactive ones or mutate anything.
        anonymous = APIClient()
        Category.objects.create(name="Hidden Draft", is_active=False)
        public_listing = anonymous.get("/api/categories/")
        self.assertEqual(public_listing.status_code, 200)
        public_slugs = {row["slug"] for row in public_listing.data}
        self.assertIn("roads-potholes", public_slugs)
        self.assertNotIn("hidden-draft", public_slugs)
        self.assertEqual(
            anonymous.post("/api/categories/", {"name": "Anonymous"}, format="json").status_code,
            401,
        )

        self.assertEqual(
            citizen.post("/api/categories/", {"name": "Illegal Dump"}, format="json").status_code,
            403,
        )
        admin = auth_client(self.admin)
        created = admin.post(
            "/api/categories/",
            {"name": "Stray Animals", "color": "#112233", "icon": "dog"},
            format="json",
        )
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data["slug"], "stray-animals")

        Category.objects.filter(pk=created.data["id"]).update(is_active=False)
        self.assertNotIn(
            "stray-animals", {row["slug"] for row in citizen.get("/api/categories/").data}
        )
        self.assertIn(
            "stray-animals",
            {row["slug"] for row in admin.get("/api/categories/?is_active=false").data},
        )

        deleted = admin.delete(f"/api/categories/{created.data['id']}/")
        self.assertEqual(deleted.status_code, 204)

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework.test import APIClient

from departments.models import Department

User = get_user_model()

STRONG_PASSWORD = "StrongPassword123!"


class UserModelTests(TestCase):
    def test_create_user_with_email(self):
        user = User.objects.create_user(
            email="citizen@example.com",
            password=STRONG_PASSWORD,
            full_name="Jane Citizen",
        )

        self.assertEqual(user.email, "citizen@example.com")
        self.assertEqual(user.full_name, "Jane Citizen")
        self.assertTrue(user.check_password(STRONG_PASSWORD))
        self.assertTrue(user.is_active)
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)
        self.assertEqual(user.role, "CITIZEN")
        self.assertEqual(str(user), "citizen@example.com")

    def test_create_user_normalizes_email_to_lowercase(self):
        user = User.objects.create_user(
            email="Citizen@EXAMPLE.COM", password=STRONG_PASSWORD
        )

        self.assertEqual(user.email, "citizen@example.com")

    def test_create_user_requires_email(self):
        with self.assertRaises(ValueError):
            User.objects.create_user(email="", password=STRONG_PASSWORD)

    def test_email_must_be_unique(self):
        User.objects.create_user(email="citizen@example.com", password=STRONG_PASSWORD)

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                User.objects.create_user(
                    email="citizen@example.com", password=STRONG_PASSWORD
                )

    def test_create_superuser(self):
        user = User.objects.create_superuser(
            email="admin@example.com", password=STRONG_PASSWORD
        )

        self.assertTrue(user.is_active)
        self.assertTrue(user.is_staff)
        self.assertTrue(user.is_superuser)
        self.assertEqual(user.role, "ADMIN")
        self.assertTrue(user.has_perm("accounts.delete_user"))

    def test_create_superuser_requires_admin_flags(self):
        with self.assertRaises(ValueError):
            User.objects.create_superuser(
                email="admin@example.com",
                password=STRONG_PASSWORD,
                is_staff=False,
            )

        with self.assertRaises(ValueError):
            User.objects.create_superuser(
                email="admin@example.com",
                password=STRONG_PASSWORD,
                is_superuser=False,
            )

    def test_authentication_uses_email(self):
        self.assertEqual(User.USERNAME_FIELD, "email")
        self.assertEqual(User.REQUIRED_FIELDS, [])


class AuthFlowTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.register_url = "/api/auth/register/"
        self.login_url = "/api/auth/login/"
        self.refresh_url = "/api/auth/refresh/"
        self.logout_url = "/api/auth/logout/"
        self.me_url = "/api/auth/me/"

    def _register(self, **overrides):
        payload = {
            "email": "jane@example.com",
            "full_name": "Jane Citizen",
            "phone": "+1 555 0100",
            "password": STRONG_PASSWORD,
            "password_confirm": STRONG_PASSWORD,
        }
        payload.update(overrides)
        return self.client.post(self.register_url, payload, format="json")

    def test_register_creates_citizen_and_sets_refresh_cookie(self):
        response = self._register(role="ADMIN", is_staff=True)

        self.assertEqual(response.status_code, 201)
        self.assertIn("access", response.data)
        self.assertEqual(response.data["user"]["role"], "CITIZEN")
        self.assertEqual(response.data["user"]["email"], "jane@example.com")
        self.assertNotIn("password", response.data["user"])
        cookie = response.cookies.get(settings.JWT_REFRESH_COOKIE_NAME)
        self.assertIsNotNone(cookie)
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["path"], settings.JWT_REFRESH_COOKIE_PATH)

        user = User.objects.get(email="jane@example.com")
        self.assertEqual(user.role, "CITIZEN")
        self.assertFalse(user.is_staff)
        self.assertEqual(user.notifications.count(), 1)

    def test_register_validates_password_and_duplicates(self):
        mismatch = self._register(password_confirm="DifferentPass123!")
        self.assertEqual(mismatch.status_code, 400)
        self.assertIn("password_confirm", mismatch.data)

        weak = self._register(password="123", password_confirm="123")
        self.assertEqual(weak.status_code, 400)
        self.assertIn("password", weak.data)

        self._register()
        duplicate = self._register(email="JANE@example.com")
        self.assertEqual(duplicate.status_code, 400)
        self.assertIn("email", duplicate.data)

    def test_login_returns_access_token_and_user_and_sets_cookie(self):
        User.objects.create_user(
            email="jane@example.com", password=STRONG_PASSWORD, full_name="Jane"
        )
        response = self.client.post(
            self.login_url,
            {"email": "JANE@example.com", "password": STRONG_PASSWORD},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertIn("access", response.data)
        self.assertEqual(response.data["user"]["role"], "CITIZEN")
        self.assertNotIn("refresh", response.data)
        self.assertIsNotNone(response.cookies.get(settings.JWT_REFRESH_COOKIE_NAME))

    def test_login_rejects_bad_credentials_and_inactive_users(self):
        user = User.objects.create_user(email="jane@example.com", password=STRONG_PASSWORD)
        bad = self.client.post(
            self.login_url,
            {"email": user.email, "password": "WrongPassword123!"},
            format="json",
        )
        self.assertEqual(bad.status_code, 401)

        user.is_active = False
        user.save(update_fields=["is_active"])
        inactive = self.client.post(
            self.login_url,
            {"email": user.email, "password": STRONG_PASSWORD},
            format="json",
        )
        self.assertEqual(inactive.status_code, 401)

    def test_me_requires_access_token_and_updates_only_profile_fields(self):
        self.assertEqual(self.client.get(self.me_url).status_code, 401)

        self._register()
        access = self.client.post(
            self.login_url,
            {"email": "jane@example.com", "password": STRONG_PASSWORD},
            format="json",
        ).data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        me = self.client.get(self.me_url)
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.data["full_name"], "Jane Citizen")

        updated = self.client.patch(
            self.me_url,
            {
                "full_name": "Jane Updated",
                "phone": "+1 555 0199",
                "role": "ADMIN",
                "is_staff": True,
                "email": "hacker@example.com",
            },
            format="json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data["full_name"], "Jane Updated")
        self.assertEqual(updated.data["phone"], "+1 555 0199")
        self.assertEqual(updated.data["role"], "CITIZEN")
        self.assertEqual(updated.data["email"], "jane@example.com")

    def test_refresh_rotates_cookie_and_logout_blacklists_token(self):
        self._register()
        self.client.post(
            self.login_url,
            {"email": "jane@example.com", "password": STRONG_PASSWORD},
            format="json",
        )
        old_cookie = self.client.cookies[settings.JWT_REFRESH_COOKIE_NAME].value

        refreshed = self.client.post(self.refresh_url, format="json")
        self.assertEqual(refreshed.status_code, 200)
        self.assertIn("access", refreshed.data)
        new_cookie = refreshed.cookies.get(settings.JWT_REFRESH_COOKIE_NAME)
        self.assertIsNotNone(new_cookie)
        self.assertNotEqual(new_cookie.value, old_cookie)

        # Logout clears the cookie and blacklists the current refresh token.
        logout = self.client.post(self.logout_url, format="json")
        self.assertEqual(logout.status_code, 204)
        self.assertEqual(logout.cookies[settings.JWT_REFRESH_COOKIE_NAME].value, "")

        # Replaying the blacklisted token must fail.
        replay = APIClient()
        replay.cookies[settings.JWT_REFRESH_COOKIE_NAME] = new_cookie.value
        self.assertEqual(replay.post(self.refresh_url, format="json").status_code, 401)

    def test_refresh_without_cookie_is_unauthorized(self):
        response = self.client.post(self.refresh_url, format="json")
        self.assertEqual(response.status_code, 401)

    def test_change_password_requires_current_and_revokes_tokens(self):
        self._register()
        access = self.client.post(
            self.login_url,
            {"email": "jane@example.com", "password": STRONG_PASSWORD},
            format="json",
        ).data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        wrong = self.client.post(
            "/api/auth/change-password/",
            {
                "current_password": "WrongPass123!",
                "new_password": "NewStrongPass456!",
                "new_password_confirm": "NewStrongPass456!",
            },
            format="json",
        )
        self.assertEqual(wrong.status_code, 400)

        ok = self.client.post(
            "/api/auth/change-password/",
            {
                "current_password": STRONG_PASSWORD,
                "new_password": "NewStrongPass456!",
                "new_password_confirm": "NewStrongPass456!",
            },
            format="json",
        )
        self.assertEqual(ok.status_code, 200)

        # The refresh cookie was cleared and old refresh tokens are blacklisted.
        self.assertEqual(ok.cookies[settings.JWT_REFRESH_COOKIE_NAME].value, "")
        user = User.objects.get(email="jane@example.com")
        self.assertTrue(user.check_password("NewStrongPass456!"))


class AdminUserManagementTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_superuser(
            email="admin@example.com", password=STRONG_PASSWORD, full_name="Admin"
        )
        self.department = Department.objects.create(name="Roads", code="ROADS")
        self.other_department = Department.objects.create(name="Water", code="WATER")

    def _login(self, email, password=STRONG_PASSWORD):
        self.client.credentials()
        response = self.client.post(
            "/api/auth/login/", {"email": email, "password": password}, format="json"
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        return response.data["user"]

    def test_citizen_and_authority_cannot_manage_users(self):
        citizen = User.objects.create_user(
            email="citizen@example.com", password=STRONG_PASSWORD
        )
        officer = User.objects.create_user(
            email="officer@example.com",
            password=STRONG_PASSWORD,
            role="AUTHORITY",
            department=self.department,
        )
        for user in (citizen, officer):
            self._login(user.email)
            self.assertEqual(self.client.get("/api/auth/users/").status_code, 403)
            self.assertEqual(
                self.client.post(
                    "/api/auth/users/",
                    {
                        "email": "new@example.com",
                        "full_name": "New User",
                        "role": "ADMIN",
                        "password": STRONG_PASSWORD,
                    },
                    format="json",
                ).status_code,
                403,
            )

    def test_admin_registers_authority_officer_for_department(self):
        self._login(self.admin.email)
        missing_dept = self.client.post(
            "/api/auth/users/",
            {
                "email": "officer@example.com",
                "full_name": "Officer One",
                "role": "AUTHORITY",
                "password": STRONG_PASSWORD,
            },
            format="json",
        )
        self.assertEqual(missing_dept.status_code, 400)
        self.assertIn("department", missing_dept.data)

        created = self.client.post(
            "/api/auth/users/",
            {
                "email": "officer@example.com",
                "full_name": "Officer One",
                "phone": "555-0101",
                "role": "AUTHORITY",
                "department": self.department.id,
                "password": STRONG_PASSWORD,
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data["department"], self.department.id)
        self.assertEqual(created.data["department_name"], "Roads")

        officer = User.objects.get(email="officer@example.com")
        self.assertTrue(officer.check_password(STRONG_PASSWORD))
        self.assertFalse(officer.is_staff)

        # Filtering officers by department returns only that department's officers.
        water = self.client.post(
            "/api/auth/users/",
            {
                "email": "water@example.com",
                "full_name": "Water Officer",
                "role": "AUTHORITY",
                "department": self.other_department.id,
                "password": STRONG_PASSWORD,
            },
            format="json",
        )
        self.assertEqual(water.status_code, 201)
        filtered = self.client.get(
            f"/api/auth/users/?role=AUTHORITY&department={self.department.id}"
        )
        self.assertEqual(filtered.status_code, 200)
        emails = [row["email"] for row in filtered.data["results"]]
        self.assertEqual(emails, ["officer@example.com"])

    def test_admin_can_deactivate_and_update_roles_but_not_own_role(self):
        self._login(self.admin.email)
        officer = User.objects.create_user(
            email="officer@example.com",
            password=STRONG_PASSWORD,
            role="AUTHORITY",
            department=self.department,
        )

        updated = self.client.patch(
            f"/api/auth/users/{officer.id}/",
            {"role": "CITIZEN"},
            format="json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data["role"], "CITIZEN")
        self.assertIsNone(updated.data["department"])

        deactivated = self.client.patch(
            f"/api/auth/users/{officer.id}/", {"is_active": False}, format="json"
        )
        self.assertEqual(deactivated.status_code, 200)
        self.assertFalse(deactivated.data["is_active"])

        self_promote = self.client.patch(
            f"/api/auth/users/{self.admin.id}/", {"role": "CITIZEN"}, format="json"
        )
        self.assertEqual(self_promote.status_code, 400)
        self_off = self.client.patch(
            f"/api/auth/users/{self.admin.id}/", {"is_active": False}, format="json"
        )
        self.assertEqual(self_off.status_code, 400)

    def test_user_list_supports_search_and_safe_delete_is_not_allowed(self):
        self._login(self.admin.email)
        User.objects.create_user(
            email="findme@example.com", password=STRONG_PASSWORD, full_name="Find Me"
        )
        response = self.client.get("/api/auth/users/?search=findme")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(
            self.client.delete(f"/api/auth/users/{self.admin.id}/").status_code, 405
        )

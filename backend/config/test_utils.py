"""Shared helpers for backend tests (not imported by production code)."""

import io

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

User = get_user_model()

PASSWORD = "StrongPassword123!"


def make_user(email, *, role="CITIZEN", department=None, full_name=None, **extra):
    full_name = full_name or email.split("@")[0].replace(".", " ").title()
    if role == "AUTHORITY":
        return User.objects.create_user(
            email=email,
            password=PASSWORD,
            full_name=full_name,
            role=role,
            department=department,
            **extra,
        )
    return User.objects.create_user(
        email=email, password=PASSWORD, full_name=full_name, role=role, **extra
    )


def make_admin(email="admin@example.com", **extra):
    return User.objects.create_superuser(
        email=email, password=PASSWORD, full_name=extra.pop("full_name", "Admin User"), **extra
    )


def make_image_file(name="photo.png", *, size=(32, 32), content_type="image/png", byte_size=None):
    """Return an in-memory image upload. ``byte_size`` pads the file with trailing bytes."""
    buffer = io.BytesIO()
    Image.new("RGB", size, color=(37, 99, 235)).save(buffer, format="PNG")
    data = buffer.getvalue()
    if byte_size is not None and byte_size > len(data):
        data += b"\0" * (byte_size - len(data))
    return SimpleUploadedFile(name, data, content_type=content_type)


def auth_client(user):
    """Return an APIClient authenticated with a real JWT access token."""
    response = APIClient().post(
        "/api/auth/login/",
        {"email": user.email, "password": PASSWORD},
        format="json",
    )
    assert response.status_code == 200, response.data
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
    return client

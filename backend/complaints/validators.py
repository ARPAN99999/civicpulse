from django.conf import settings
from django.core.exceptions import ValidationError

ALLOWED_IMAGE_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


def validate_image_file(file):
    """Restrict uploaded complaint/resolution photos by size, extension and MIME type."""
    max_size = getattr(settings, "MAX_UPLOAD_SIZE", 5 * 1024 * 1024)
    size = getattr(file, "size", None)
    if size is not None and size > max_size:
        raise ValidationError(
            f"Image must be {max_size // (1024 * 1024)} MB or smaller."
        )

    name = getattr(file, "name", "") or ""
    extension = "." + name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if extension not in ALLOWED_IMAGE_EXTENSIONS:
        raise ValidationError("Only JPG, PNG, and WebP images are allowed.")

    content_type = getattr(file, "content_type", "") or ""
    if content_type and content_type.lower() not in ALLOWED_IMAGE_CONTENT_TYPES:
        raise ValidationError("Only JPG, PNG, and WebP images are allowed.")

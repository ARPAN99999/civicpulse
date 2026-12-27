from rest_framework.permissions import SAFE_METHODS, BasePermission

from accounts.models import Role


def user_role(user):
    """Return the effective role of an authenticated user, or None."""
    if not user or not user.is_authenticated:
        return None
    if getattr(user, "is_superuser", False) or user.role == Role.ADMIN:
        return Role.ADMIN
    return user.role


class IsAdminRole(BasePermission):
    message = "Administrator access is required."

    def has_permission(self, request, view):
        return user_role(request.user) == Role.ADMIN


class IsAuthorityOrAdmin(BasePermission):
    message = "Authority or administrator access is required."

    def has_permission(self, request, view):
        return user_role(request.user) in (Role.AUTHORITY, Role.ADMIN)


class IsCitizenRole(BasePermission):
    message = "Only citizens can perform this action."

    def has_permission(self, request, view):
        return user_role(request.user) == Role.CITIZEN


class IsAdminOrReadOnly(BasePermission):
    """Authenticated users may read; only administrators may write."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.method in SAFE_METHODS:
            return True
        return user_role(request.user) == Role.ADMIN

from django.contrib.auth.forms import BaseUserCreationForm, UserChangeForm

from .models import User


class UserCreationForm(BaseUserCreationForm):
    """Form for creating a new user in the Django admin."""

    class Meta(BaseUserCreationForm.Meta):
        model = User
        fields = ("email", "full_name", "phone", "role", "department")


class CustomUserChangeForm(UserChangeForm):
    """Form for editing an existing user in the Django admin."""

    class Meta(UserChangeForm.Meta):
        model = User
        fields = ("email", "full_name", "phone", "role", "department")

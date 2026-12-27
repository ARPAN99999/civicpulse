from django.core.validators import RegexValidator
from rest_framework import serializers

from .models import Department

CODE_PATTERN = RegexValidator(
    regex=r"^[A-Z0-9_-]+$",
    message="Code may only contain uppercase letters, digits, hyphens and underscores.",
)


class DepartmentSerializer(serializers.ModelSerializer):
    name = serializers.CharField(max_length=120, validators=[])
    code = serializers.CharField(max_length=20, validators=[])
    officers_count = serializers.SerializerMethodField()

    class Meta:
        model = Department
        fields = [
            "id",
            "name",
            "code",
            "description",
            "contact_email",
            "contact_phone",
            "is_active",
            "officers_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "officers_count", "created_at", "updated_at"]

    def get_officers_count(self, obj):
        annotated = getattr(obj, "officers_count", None)
        if annotated is not None:
            return annotated
        return obj.officers.filter(is_active=True).count()

    def validate_name(self, value):
        name = value.strip()
        if len(name) < 2:
            raise serializers.ValidationError("Department name must be at least 2 characters long.")
        qs = Department.objects.filter(name__iexact=name)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("A department with this name already exists.")
        return name

    def validate_code(self, value):
        code = value.strip().upper()
        CODE_PATTERN(code)
        qs = Department.objects.filter(code__iexact=code)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("A department with this code already exists.")
        return code

    def validate_description(self, value):
        return value.strip()

from django.db import transaction
from rest_framework import serializers

from accounts.models import Role, User
from accounts.permissions import user_role
from departments.models import Department
from notifications.models import NotificationType
from notifications.services import notify

from .models import Category, Complaint, ComplaintHistory, Priority, Status
from .services import ASSIGNABLE_STATUSES, authority_can_manage
from .validators import validate_image_file


class CategoryMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "slug", "color", "icon"]


class CategorySerializer(serializers.ModelSerializer):
    default_department_name = serializers.SerializerMethodField()
    complaint_count = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "color",
            "icon",
            "default_department",
            "default_department_name",
            "is_active",
            "complaint_count",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "slug",
            "default_department_name",
            "complaint_count",
            "created_at",
        ]

    def get_default_department_name(self, obj):
        return obj.default_department.name if obj.default_department_id else None

    def get_complaint_count(self, obj):
        annotated = getattr(obj, "complaint_count", None)
        return annotated if annotated is not None else obj.complaints.count()

    def validate_name(self, value):
        name = value.strip()
        if len(name) < 2:
            raise serializers.ValidationError("Category name must be at least 2 characters long.")
        return name

    def validate_color(self, value):
        value = value.strip()
        if not value.startswith("#") or len(value) != 7:
            raise serializers.ValidationError("Color must be a hex value such as #2563EB.")
        try:
            int(value[1:], 16)
        except ValueError:
            raise serializers.ValidationError("Color must be a hex value such as #2563EB.")
        return value.upper()

    def validate_icon(self, value):
        value = (value or "").strip()
        return value or "clipboard-list"


class UserMiniSerializer(serializers.ModelSerializer):
    role_display = serializers.CharField(source="get_role_display", read_only=True)

    class Meta:
        model = User
        fields = ["id", "full_name", "email", "phone", "role", "role_display"]


class DepartmentMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ["id", "name", "code"]


class ComplaintHistorySerializer(serializers.ModelSerializer):
    actor = UserMiniSerializer(read_only=True)
    event_display = serializers.CharField(source="get_event_display", read_only=True)
    from_status_display = serializers.CharField(
        source="get_from_status_display", read_only=True
    )
    to_status_display = serializers.CharField(
        source="get_to_status_display", read_only=True
    )

    class Meta:
        model = ComplaintHistory
        fields = [
            "id",
            "actor",
            "event",
            "event_display",
            "from_status",
            "from_status_display",
            "to_status",
            "to_status_display",
            "note",
            "created_at",
        ]
        read_only_fields = fields


class ComplaintListSerializer(serializers.ModelSerializer):
    category = CategoryMiniSerializer(read_only=True)
    citizen = UserMiniSerializer(read_only=True)
    department = DepartmentMiniSerializer(read_only=True)
    assigned_officer = UserMiniSerializer(read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    priority_display = serializers.CharField(source="get_priority_display", read_only=True)
    latitude = serializers.FloatField(read_only=True)
    longitude = serializers.FloatField(read_only=True)

    class Meta:
        model = Complaint
        fields = [
            "id",
            "complaint_id",
            "title",
            "category",
            "citizen",
            "status",
            "status_display",
            "priority",
            "priority_display",
            "address",
            "area",
            "latitude",
            "longitude",
            "photo",
            "department",
            "assigned_officer",
            "created_at",
            "updated_at",
            "resolved_at",
            "citizen_verified_at",
        ]
        read_only_fields = fields


class ComplaintSerializer(ComplaintListSerializer):
    history = ComplaintHistorySerializer(many=True, read_only=True)
    can_edit = serializers.SerializerMethodField()
    can_verify = serializers.SerializerMethodField()
    can_manage = serializers.SerializerMethodField()
    can_assign = serializers.SerializerMethodField()

    class Meta(ComplaintListSerializer.Meta):
        fields = ComplaintListSerializer.Meta.fields + [
            "description",
            "resolution_note",
            "resolution_photo",
            "rejection_reason",
            "history",
            "can_edit",
            "can_verify",
            "can_manage",
            "can_assign",
        ]
        read_only_fields = fields

    def _user(self):
        request = self.context.get("request")
        return request.user if request else None

    def get_can_edit(self, obj):
        user = self._user()
        return bool(
            user
            and obj.citizen_id == user.id
            and obj.status in (Status.SUBMITTED, Status.UNDER_REVIEW)
        )

    def get_can_verify(self, obj):
        user = self._user()
        return bool(user and obj.citizen_id == user.id and obj.status == Status.RESOLVED)

    def get_can_manage(self, obj):
        user = self._user()
        return bool(user and user.is_authenticated and authority_can_manage(user, obj))

    def get_can_assign(self, obj):
        user = self._user()
        return bool(
            user
            and user.is_authenticated
            and user_role(user) == Role.ADMIN
            and obj.status in ASSIGNABLE_STATUSES
        )


class ComplaintWriteSerializer(serializers.ModelSerializer):
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all())
    title = serializers.CharField(max_length=160, min_length=5)
    description = serializers.CharField(min_length=10, max_length=5000)
    address = serializers.CharField(max_length=255, min_length=3)
    area = serializers.CharField(max_length=120, required=False, allow_blank=True)
    latitude = serializers.FloatField(min_value=-90, max_value=90)
    longitude = serializers.FloatField(min_value=-180, max_value=180)
    photo = serializers.ImageField(
        required=False, allow_null=True, validators=[validate_image_file]
    )

    class Meta:
        model = Complaint
        fields = [
            "category",
            "title",
            "description",
            "address",
            "area",
            "latitude",
            "longitude",
            "photo",
        ]

    def validate_category(self, value):
        if self.instance and self.instance.category_id == value.pk:
            return value
        if not value.is_active:
            raise serializers.ValidationError("This category is not available.")
        return value

    def validate_title(self, value):
        title = value.strip()
        if len(title) < 5:
            raise serializers.ValidationError("Title must be at least 5 characters long.")
        return title

    def validate_description(self, value):
        description = value.strip()
        if len(description) < 10:
            raise serializers.ValidationError(
                "Description must be at least 10 characters long."
            )
        return description

    def validate_address(self, value):
        address = value.strip()
        if len(address) < 3:
            raise serializers.ValidationError("Address must be at least 3 characters long.")
        return address

    def validate_area(self, value):
        return (value or "").strip()

    @transaction.atomic
    def create(self, validated_data):
        user = self.context["request"].user
        complaint = Complaint.objects.create(citizen=user, **validated_data)
        ComplaintHistory.objects.create(
            complaint=complaint,
            actor=user,
            event=ComplaintHistory.Event.CREATED,
            to_status=Status.SUBMITTED,
            note="Complaint submitted.",
        )
        notify(
            recipient=user,
            notification_type=NotificationType.STATUS_UPDATE,
            title="Complaint submitted",
            message=(
                f"Your complaint {complaint.complaint_id} was submitted successfully "
                "and is awaiting review."
            ),
            complaint=complaint,
        )
        return complaint


class ComplaintAssignSerializer(serializers.Serializer):
    department = serializers.PrimaryKeyRelatedField(queryset=Department.objects.all())
    assigned_officer = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role=Role.AUTHORITY, is_active=True),
        required=False,
        allow_null=True,
    )
    priority = serializers.ChoiceField(choices=Priority.choices, required=False)
    note = serializers.CharField(required=False, allow_blank=True, max_length=1000)

    def validate_department(self, value):
        if not value.is_active:
            raise serializers.ValidationError("This department is inactive.")
        return value

    def validate(self, attrs):
        officer = attrs.get("assigned_officer")
        department = attrs.get("department")
        if officer is not None and officer.department_id != department.id:
            raise serializers.ValidationError(
                {"assigned_officer": "The selected officer does not belong to this department."}
            )
        return attrs


class ComplaintStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Status.choices)
    note = serializers.CharField(required=False, allow_blank=True, max_length=3000)
    resolution_photo = serializers.ImageField(
        required=False, allow_null=True, validators=[validate_image_file]
    )


class ResolutionVerificationSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=["verify", "reopen"])
    note = serializers.CharField(required=False, allow_blank=True, max_length=2000)


class PublicMapComplaintSerializer(serializers.ModelSerializer):
    category = CategoryMiniSerializer(read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    latitude = serializers.FloatField(read_only=True)
    longitude = serializers.FloatField(read_only=True)

    class Meta:
        model = Complaint
        fields = [
            "id",
            "complaint_id",
            "title",
            "category",
            "status",
            "status_display",
            "latitude",
            "longitude",
            "area",
            "address",
            "created_at",
            "resolved_at",
        ]
        read_only_fields = fields

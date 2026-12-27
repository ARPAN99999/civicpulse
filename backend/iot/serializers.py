from rest_framework import serializers

from accounts.models import User
from departments.models import Department

from .models import (
    DEVICE_ID_VALIDATOR,
    AlertType,
    DeviceStatus,
    DeviceType,
    IoTAlert,
    IoTDevice,
    SensorReading,
)


class IoTDeviceSerializer(serializers.ModelSerializer):
    device_type_display = serializers.CharField(
        source="get_device_type_display", read_only=True
    )
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    latitude = serializers.FloatField(
        required=False, allow_null=True, min_value=-90, max_value=90
    )
    longitude = serializers.FloatField(
        required=False, allow_null=True, min_value=-180, max_value=180
    )
    alert_min = serializers.FloatField(
        required=False, allow_null=True, min_value=-999999999, max_value=999999999
    )
    alert_max = serializers.FloatField(
        required=False, allow_null=True, min_value=-999999999, max_value=999999999
    )
    department_name = serializers.SerializerMethodField()
    is_stale = serializers.SerializerMethodField()
    latest_reading = serializers.SerializerMethodField()
    unacknowledged_alerts = serializers.SerializerMethodField()
    readings_count = serializers.SerializerMethodField()

    class Meta:
        model = IoTDevice
        fields = [
            "id",
            "device_id",
            "device_name",
            "device_type",
            "device_type_display",
            "location",
            "latitude",
            "longitude",
            "status",
            "status_display",
            "last_seen",
            "is_stale",
            "sensor_type",
            "unit",
            "alert_min",
            "alert_max",
            "department",
            "department_name",
            "latest_reading",
            "unacknowledged_alerts",
            "readings_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "status",
            "last_seen",
            "device_type_display",
            "status_display",
            "department_name",
            "is_stale",
            "latest_reading",
            "unacknowledged_alerts",
            "readings_count",
            "created_at",
            "updated_at",
        ]

    def get_department_name(self, obj):
        return obj.department.name if obj.department_id else None

    def get_is_stale(self, obj):
        from .services import is_device_stale

        return is_device_stale(obj)

    def get_latest_reading(self, obj):
        annotated = getattr(obj, "latest_reading_obj", None)
        if annotated is not None:
            return {
                "value": float(annotated.value),
                "unit": annotated.unit,
                "sensor_type": annotated.sensor_type,
                "recorded_at": annotated.recorded_at,
            }
        reading = obj.readings.first()
        if reading is None:
            return None
        return {
            "value": float(reading.value),
            "unit": reading.unit,
            "sensor_type": reading.sensor_type,
            "recorded_at": reading.recorded_at,
        }

    def get_unacknowledged_alerts(self, obj):
        annotated = getattr(obj, "unacknowledged_alerts_count", None)
        if annotated is not None:
            return annotated
        return obj.alerts.filter(is_acknowledged=False).count()

    def get_readings_count(self, obj):
        annotated = getattr(obj, "readings_total", None)
        if annotated is not None:
            return annotated
        return obj.readings.count()

    def validate_device_id(self, value):
        device_id = value.strip()
        DEVICE_ID_VALIDATOR(device_id)
        queryset = IoTDevice.objects.filter(device_id__iexact=device_id)
        if self.instance:
            queryset = queryset.exclude(pk=self.instance.pk)
        if queryset.exists():
            raise serializers.ValidationError("A device with this device ID already exists.")
        return device_id

    def validate_device_name(self, value):
        name = value.strip()
        if len(name) < 2:
            raise serializers.ValidationError("Device name must be at least 2 characters long.")
        return name

    def validate_location(self, value):
        location = value.strip()
        if len(location) < 2:
            raise serializers.ValidationError("Location must be at least 2 characters long.")
        return location

    def validate_sensor_type(self, value):
        sensor_type = value.strip().lower()
        if not sensor_type:
            raise serializers.ValidationError("Sensor type is required.")
        if len(sensor_type) > 50:
            raise serializers.ValidationError("Sensor type must be at most 50 characters.")
        return sensor_type

    def validate_device_type(self, value):
        if value not in DeviceType.values:
            raise serializers.ValidationError("Invalid device type.")
        return value

    def validate(self, attrs):
        instance = self.instance
        alert_min = attrs.get("alert_min", instance.alert_min if instance else None)
        alert_max = attrs.get("alert_max", instance.alert_max if instance else None)
        if alert_min is not None and alert_max is not None and alert_min > alert_max:
            raise serializers.ValidationError(
                {"alert_min": "Minimum threshold cannot be greater than the maximum threshold."}
            )
        return attrs


class SensorReadingSerializer(serializers.ModelSerializer):
    device_id = serializers.CharField(source="device.device_id", read_only=True)
    device_name = serializers.CharField(source="device.device_name", read_only=True)
    value = serializers.FloatField(read_only=True)

    class Meta:
        model = SensorReading
        fields = [
            "id",
            "device_id",
            "device_name",
            "sensor_type",
            "value",
            "unit",
            "recorded_at",
            "created_at",
        ]
        read_only_fields = fields


class AlertUserMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "full_name", "email"]


class IoTAlertSerializer(serializers.ModelSerializer):
    device_id = serializers.CharField(source="device.device_id", read_only=True)
    device_name = serializers.CharField(source="device.device_name", read_only=True)
    device = serializers.PrimaryKeyRelatedField(read_only=True)
    alert_type_display = serializers.CharField(
        source="get_alert_type_display", read_only=True
    )
    value = serializers.FloatField(read_only=True)
    threshold = serializers.FloatField(read_only=True)
    acknowledged_by = AlertUserMiniSerializer(read_only=True)
    acknowledged_by_name = serializers.SerializerMethodField()

    class Meta:
        model = IoTAlert
        fields = [
            "id",
            "device",
            "device_id",
            "device_name",
            "reading",
            "alert_type",
            "alert_type_display",
            "value",
            "threshold",
            "message",
            "is_acknowledged",
            "acknowledged_by",
            "acknowledged_by_name",
            "acknowledged_at",
            "created_at",
        ]
        read_only_fields = fields

    def get_acknowledged_by_name(self, obj):
        if not obj.acknowledged_by_id:
            return None
        return obj.acknowledged_by.full_name or obj.acknowledged_by.email


class DeviceStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=DeviceStatus.choices)


class DepartmentMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ["id", "name", "code"]

from django.contrib import admin

from .models import IoTAlert, IoTDevice, SensorReading


@admin.register(IoTDevice)
class IoTDeviceAdmin(admin.ModelAdmin):
    list_display = (
        "device_id",
        "device_name",
        "device_type",
        "status",
        "sensor_type",
        "location",
        "last_seen",
    )
    list_filter = ("device_type", "status", "department")
    search_fields = ("device_id", "device_name", "location", "sensor_type")
    readonly_fields = ("last_seen", "created_at", "updated_at")


@admin.register(SensorReading)
class SensorReadingAdmin(admin.ModelAdmin):
    list_display = ("device", "sensor_type", "value", "unit", "recorded_at")
    list_filter = ("sensor_type",)
    search_fields = ("device__device_id", "device__device_name")
    readonly_fields = ("created_at",)


@admin.register(IoTAlert)
class IoTAlertAdmin(admin.ModelAdmin):
    list_display = (
        "device",
        "alert_type",
        "value",
        "threshold",
        "is_acknowledged",
        "created_at",
    )
    list_filter = ("alert_type", "is_acknowledged")
    search_fields = ("device__device_id", "message")
    readonly_fields = ("created_at",)

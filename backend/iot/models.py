from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models
from django.db.models import F, Q

DEVICE_ID_VALIDATOR = RegexValidator(
    regex=r"^[A-Za-z0-9_-]{1,64}$",
    message="Device ID may only contain letters, digits, hyphens and underscores (max 64 characters).",
)


class DeviceType(models.TextChoices):
    AIR_QUALITY = "air_quality", "Air quality"
    WATER_LEVEL = "water_level", "Water level"
    NOISE = "noise", "Noise"
    TEMPERATURE = "temperature", "Temperature"
    HUMIDITY = "humidity", "Humidity"
    WEATHER = "weather", "Weather"
    OTHER = "other", "Other"


class DeviceStatus(models.TextChoices):
    ONLINE = "online", "Online"
    OFFLINE = "offline", "Offline"
    MAINTENANCE = "maintenance", "Maintenance"


class IoTDevice(models.Model):
    """A registered IoT sensor device. Readings arrive via MQTT (or the simulator)."""

    device_id = models.CharField(
        max_length=64, unique=True, validators=[DEVICE_ID_VALIDATOR]
    )
    device_name = models.CharField(max_length=150)
    device_type = models.CharField(
        max_length=30, choices=DeviceType.choices, default=DeviceType.OTHER, db_index=True
    )
    location = models.CharField(max_length=255)
    latitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        null=True,
        blank=True,
        validators=[MinValueValidator(-90), MaxValueValidator(90)],
    )
    longitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        null=True,
        blank=True,
        validators=[MinValueValidator(-180), MaxValueValidator(180)],
    )
    status = models.CharField(
        max_length=20,
        choices=DeviceStatus.choices,
        default=DeviceStatus.OFFLINE,
        db_index=True,
    )
    last_seen = models.DateTimeField(null=True, blank=True)
    sensor_type = models.CharField(
        max_length=50,
        help_text="Primary measurement reported by the device, e.g. aqi, water_level_cm, noise_db.",
    )
    unit = models.CharField(max_length=20, blank=True)
    alert_min = models.DecimalField(max_digits=12, decimal_places=3, null=True, blank=True)
    alert_max = models.DecimalField(max_digits=12, decimal_places=3, null=True, blank=True)
    department = models.ForeignKey(
        "departments.Department",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="iot_devices",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["device_name", "device_id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(alert_min__isnull=True)
                | Q(alert_max__isnull=True)
                | Q(alert_min__lte=F("alert_max")),
                name="iot_device_threshold_range",
            )
        ]

    def __str__(self):
        return f"{self.device_name} ({self.device_id})"

    def save(self, *args, **kwargs):
        self.device_id = self.device_id.strip()
        self.device_name = self.device_name.strip()
        self.sensor_type = self.sensor_type.strip().lower()
        self.unit = self.unit.strip()
        self.location = self.location.strip()
        super().save(*args, **kwargs)


class SensorReading(models.Model):
    """A single timestamped measurement reported by an IoT device."""

    device = models.ForeignKey(
        IoTDevice, on_delete=models.CASCADE, related_name="readings"
    )
    sensor_type = models.CharField(max_length=50)
    value = models.DecimalField(max_digits=12, decimal_places=3)
    unit = models.CharField(max_length=20, blank=True)
    recorded_at = models.DateTimeField(db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-recorded_at", "-id"]
        indexes = [
            models.Index(fields=["device", "-recorded_at"], name="iot_reading_device_time_idx"),
            models.Index(fields=["device", "sensor_type"], name="iot_reading_device_type_idx"),
        ]

    def __str__(self):
        return f"{self.device.device_id} {self.sensor_type}={self.value} @ {self.recorded_at}"


class AlertType(models.TextChoices):
    HIGH = "threshold_high", "Above maximum threshold"
    LOW = "threshold_low", "Below minimum threshold"


class IoTAlert(models.Model):
    """Threshold anomaly alert generated from an ingested sensor reading."""

    device = models.ForeignKey(IoTDevice, on_delete=models.CASCADE, related_name="alerts")
    reading = models.ForeignKey(
        SensorReading,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="alerts",
    )
    alert_type = models.CharField(max_length=20, choices=AlertType.choices)
    value = models.DecimalField(max_digits=12, decimal_places=3)
    threshold = models.DecimalField(max_digits=12, decimal_places=3)
    message = models.CharField(max_length=255)
    is_acknowledged = models.BooleanField(default=False, db_index=True)
    acknowledged_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="acknowledged_iot_alerts",
    )
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(
                fields=["device", "is_acknowledged", "-created_at"],
                name="iot_alert_device_ack_idx",
            )
        ]

    def __str__(self):
        return f"{self.device.device_id}: {self.message}"

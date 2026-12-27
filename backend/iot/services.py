"""IoT ingestion services shared by the MQTT listener, REST API and simulator."""

import json
from datetime import datetime, timedelta, timezone as dt_timezone
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from .models import AlertType, DeviceStatus, IoTAlert, IoTDevice, SensorReading


class IngestionError(ValueError):
    """Base error for rejected MQTT payloads."""


class DeviceNotFoundError(IngestionError):
    pass


class InvalidPayloadError(IngestionError):
    pass


def _format_number(value):
    return format(Decimal(value).normalize(), "f")


def _to_decimal(value, field_name):
    if value is None or isinstance(value, bool):
        raise InvalidPayloadError(f"'{field_name}' must be a number.")
    if isinstance(value, str):
        value = value.strip()
        if not value:
            raise InvalidPayloadError(f"'{field_name}' must be a number.")
    try:
        number = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise InvalidPayloadError(f"'{field_name}' must be a number.")
    if not number.is_finite():
        raise InvalidPayloadError(f"'{field_name}' must be a finite number.")
    if abs(number) >= Decimal("1000000000"):
        raise InvalidPayloadError(f"'{field_name}' is out of range.")
    return number


def _parse_recorded_at(value):
    if value in (None, ""):
        return timezone.now()
    if isinstance(value, datetime):
        parsed = value
    elif isinstance(value, str):
        parsed = parse_datetime(value.strip())
        if parsed is None:
            raise InvalidPayloadError("Invalid 'recorded_at' timestamp; use ISO 8601.")
    else:
        raise InvalidPayloadError("Invalid 'recorded_at' timestamp; use ISO 8601.")
    if timezone.is_naive(parsed):
        parsed = timezone.make_aware(parsed, dt_timezone.utc)
    return parsed


def _decode_json_payload(payload):
    if isinstance(payload, (bytes, bytearray)):
        try:
            payload = payload.decode("utf-8")
        except UnicodeDecodeError:
            raise InvalidPayloadError("Payload is not valid UTF-8.")
    if isinstance(payload, str):
        text = payload.strip()
        if not text:
            raise InvalidPayloadError("Payload is empty.")
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            raise InvalidPayloadError("Payload is not valid JSON.")
    if isinstance(payload, (dict, list)):
        return payload
    raise InvalidPayloadError("Unsupported payload type.")


def _normalize_readings(payload):
    data = _decode_json_payload(payload)
    if isinstance(data, dict):
        if "readings" in data:
            items = data["readings"]
            if not isinstance(items, list) or not items:
                raise InvalidPayloadError("'readings' must be a non-empty list.")
            return items
        return [data]
    if isinstance(data, list):
        if not data:
            raise InvalidPayloadError("Payload contains no readings.")
        return data
    raise InvalidPayloadError("Reading payload must be a JSON object or list.")


def _alert_message(device, sensor_type, value, unit, comparison, threshold):
    suffix = f" {unit}" if unit else ""
    return (
        f"{device.device_name}: {sensor_type} reading {_format_number(value)}{suffix} "
        f"is {comparison} {_format_number(threshold)}{suffix}."
    )


@transaction.atomic
def ingest_reading_payload(device_id, payload, *, received_at=None):
    """Validate and store one or more readings for a registered device.

    Accepts a single reading object, a list of readings, or ``{"readings": [...]}``.
    Raises ``DeviceNotFoundError`` / ``InvalidPayloadError`` without partial writes.
    Threshold alerts are raised for the device's primary ``sensor_type``.
    """
    device = IoTDevice.objects.select_for_update().filter(device_id=device_id).first()
    if device is None:
        raise DeviceNotFoundError(f"Unknown device '{device_id}'.")

    raw_readings = _normalize_readings(payload)
    parsed = []
    for index, raw in enumerate(raw_readings, start=1):
        if not isinstance(raw, dict):
            raise InvalidPayloadError(f"Reading #{index} must be a JSON object.")

        sensor_type = raw.get("sensor_type", device.sensor_type)
        if not isinstance(sensor_type, str) or not sensor_type.strip():
            raise InvalidPayloadError(f"Reading #{index}: 'sensor_type' must be a non-empty string.")
        sensor_type = sensor_type.strip().lower()
        if len(sensor_type) > 50:
            raise InvalidPayloadError(f"Reading #{index}: 'sensor_type' is too long.")

        unit = raw.get("unit", device.unit)
        if unit is None:
            unit = ""
        if not isinstance(unit, str):
            raise InvalidPayloadError(f"Reading #{index}: 'unit' must be a string.")
        unit = unit.strip()[:20]

        value = _to_decimal(raw.get("value"), f"readings[{index}].value")
        recorded_at = _parse_recorded_at(raw.get("recorded_at"))
        parsed.append((sensor_type, value, unit, recorded_at))

    now = received_at or timezone.now()
    primary_sensor = device.sensor_type.strip().lower()
    readings = []
    alerts = []
    for sensor_type, value, unit, recorded_at in parsed:
        reading = SensorReading.objects.create(
            device=device,
            sensor_type=sensor_type,
            value=value,
            unit=unit,
            recorded_at=recorded_at,
        )
        readings.append(reading)

        if sensor_type != primary_sensor:
            continue
        if device.alert_max is not None and value > device.alert_max:
            alerts.append(
                IoTAlert(
                    device=device,
                    reading=reading,
                    alert_type=AlertType.HIGH,
                    value=value,
                    threshold=device.alert_max,
                    message=_alert_message(
                        device,
                        sensor_type,
                        value,
                        unit or device.unit,
                        f"above the maximum threshold of",
                        device.alert_max,
                    ),
                )
            )
        elif device.alert_min is not None and value < device.alert_min:
            alerts.append(
                IoTAlert(
                    device=device,
                    reading=reading,
                    alert_type=AlertType.LOW,
                    value=value,
                    threshold=device.alert_min,
                    message=_alert_message(
                        device,
                        sensor_type,
                        value,
                        unit or device.unit,
                        f"below the minimum threshold of",
                        device.alert_min,
                    ),
                )
            )
    if alerts:
        IoTAlert.objects.bulk_create(alerts)

    latest_seen = max([now, *(reading.recorded_at for reading in readings)])
    if device.last_seen is not None:
        latest_seen = max(latest_seen, device.last_seen)
    device.last_seen = latest_seen
    if device.status == DeviceStatus.OFFLINE:
        device.status = DeviceStatus.ONLINE
    device.save(update_fields=["last_seen", "status", "updated_at"])
    return readings


@transaction.atomic
def ingest_status_payload(device_id, payload, *, received_at=None):
    """Update a registered device's online/offline/maintenance status."""
    device = IoTDevice.objects.select_for_update().filter(device_id=device_id).first()
    if device is None:
        raise DeviceNotFoundError(f"Unknown device '{device_id}'.")

    raw = payload
    if isinstance(raw, (bytes, bytearray)):
        try:
            raw = raw.decode("utf-8")
        except UnicodeDecodeError:
            raise InvalidPayloadError("Payload is not valid UTF-8.")

    status = None
    if isinstance(raw, dict):
        status = raw.get("status")
    elif isinstance(raw, str):
        text = raw.strip()
        if text.startswith("{"):
            try:
                data = json.loads(text)
            except json.JSONDecodeError:
                raise InvalidPayloadError("Payload is not valid JSON.")
            if not isinstance(data, dict):
                raise InvalidPayloadError("Status payload must be a JSON object.")
            status = data.get("status")
        else:
            status = text
    if not isinstance(status, str) or not status.strip():
        raise InvalidPayloadError("Status payload must include a 'status' value.")
    status = status.strip().lower()
    if status not in DeviceStatus.values:
        raise InvalidPayloadError(
            f"Unknown device status '{status}'. Expected one of: {', '.join(DeviceStatus.values)}."
        )

    now = received_at or timezone.now()
    device.status = status
    if status == DeviceStatus.ONLINE:
        device.last_seen = max(device.last_seen, now) if device.last_seen else now
    device.save(update_fields=["status", "last_seen", "updated_at"])
    return device


def parse_device_topic(topic, prefix=None):
    """Return ``(device_id, kind)`` for ``<prefix>/devices/<id>/(readings|status)`` topics."""
    prefix = prefix if prefix is not None else settings.MQTT_TOPIC_PREFIX
    prefix_parts = [part for part in str(prefix or "").strip("/").split("/") if part]
    parts = str(topic or "").strip("/").split("/")
    if len(parts) != len(prefix_parts) + 3:
        return None
    if parts[: len(prefix_parts)] != prefix_parts:
        return None
    if parts[len(prefix_parts)] != "devices":
        return None
    device_id, kind = parts[-2], parts[-1]
    if not device_id or kind not in ("readings", "status"):
        return None
    return device_id, kind


def handle_mqtt_message(topic, payload, prefix=None):
    """Dispatch an MQTT message to the appropriate ingestion service."""
    parsed = parse_device_topic(topic, prefix=prefix)
    if parsed is None:
        return None
    device_id, kind = parsed
    if kind == "readings":
        return ingest_reading_payload(device_id, payload)
    return ingest_status_payload(device_id, payload)


def is_device_stale(device, timeout_seconds=None, now=None):
    """Whether an online device has missed its expected reporting window."""
    timeout = (
        settings.IOT_OFFLINE_AFTER_SECONDS
        if timeout_seconds is None
        else timeout_seconds
    )
    now = now or timezone.now()
    cutoff = now - timedelta(seconds=timeout)
    if device.status != DeviceStatus.ONLINE:
        return False
    return device.last_seen is None or device.last_seen < cutoff


def refresh_stale_devices(timeout_seconds=None, now=None):
    """Mark online devices that have not reported recently as offline."""
    timeout = (
        settings.IOT_OFFLINE_AFTER_SECONDS
        if timeout_seconds is None
        else timeout_seconds
    )
    now = now or timezone.now()
    cutoff = now - timedelta(seconds=timeout)
    return (
        IoTDevice.objects.filter(status=DeviceStatus.ONLINE)
        .filter(Q(last_seen__lt=cutoff) | Q(last_seen__isnull=True))
        .update(status=DeviceStatus.OFFLINE, updated_at=now)
    )

"""Synthetic sensor reading generator for development and demo use ONLY.

No physical sensors or hardware integrations are implied. Values are fabricated
locally with a random number generator and clearly labelled as simulated.
"""

import random

from django.utils import timezone

from .models import DeviceType

# Plausible synthetic value ranges per sensor type. These are demo assumptions,
# not calibrated measurements from real hardware.
SENSOR_PROFILES = {
    "aqi": {"unit": "AQI", "range": (42.0, 118.0)},
    "pm25": {"unit": "µg/m³", "range": (12.0, 78.0)},
    "pm10": {"unit": "µg/m³", "range": (35.0, 130.0)},
    "water_level_cm": {"unit": "cm", "range": (25.0, 90.0)},
    "noise_db": {"unit": "dB", "range": (46.0, 80.0)},
    "temperature_c": {"unit": "°C", "range": (20.0, 35.0)},
    "humidity_pct": {"unit": "%", "range": (38.0, 82.0)},
    "rainfall_mm": {"unit": "mm", "range": (0.0, 22.0)},
}

DEVICE_TYPE_DEFAULTS = {
    DeviceType.AIR_QUALITY: ("aqi", "AQI"),
    DeviceType.WATER_LEVEL: ("water_level_cm", "cm"),
    DeviceType.NOISE: ("noise_db", "dB"),
    DeviceType.TEMPERATURE: ("temperature_c", "°C"),
    DeviceType.HUMIDITY: ("humidity_pct", "%"),
    DeviceType.WEATHER: ("rainfall_mm", "mm"),
    DeviceType.OTHER: ("reading", "units"),
}


def profile_for(sensor_type, unit=""):
    key = (sensor_type or "").strip().lower()
    if key in SENSOR_PROFILES:
        return SENSOR_PROFILES[key]
    for candidate, profile in SENSOR_PROFILES.items():
        if key.startswith(candidate):
            return profile
    return {"unit": unit or "units", "range": (10.0, 90.0)}


def generate_simulated_reading(device, rng=None):
    """Return a simulated reading payload for ``device`` (never real sensor data)."""
    rng = rng or random.Random()
    profile = profile_for(device.sensor_type, device.unit)
    low, high = profile["range"]
    value = rng.uniform(low, high)

    alert_max = float(device.alert_max) if device.alert_max is not None else None
    alert_min = float(device.alert_min) if device.alert_min is not None else None
    roll = rng.random()
    if alert_max is not None and roll < 0.15:
        # Occasional synthetic spike to exercise anomaly alerts.
        value = alert_max + max(abs(alert_max) * rng.uniform(0.05, 0.2), 1.0)
    elif alert_min is not None and roll > 0.93:
        value = alert_min - max(abs(alert_min) * rng.uniform(0.05, 0.2), 1.0)

    return {
        "sensor_type": device.sensor_type,
        "value": round(value, 2),
        "unit": device.unit or profile["unit"],
        "recorded_at": timezone.now().isoformat(),
        "simulated": True,
    }

"""Publish SIMULATED sensor readings for registered IoT devices.

IMPORTANT: Every value produced by this command is synthetic demo data created
with a random number generator. It does not connect to, or represent readings
from, any real sensor hardware.

Two transports are supported:
  * default      -> publish JSON payloads to the configured MQTT broker
                    (run ``mqtt_listen`` in another process to ingest them).
  * --direct     -> skip MQTT and ingest through the same validation service
                    the MQTT listener uses (handy when no broker is installed).
"""

import json
import random
import time

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import close_old_connections
from django.utils import timezone

from iot.models import IoTDevice
from iot.mqtt import build_mqtt_client, readings_topic, status_topic
from iot.services import ingest_reading_payload, ingest_status_payload
from iot.simulator import generate_simulated_reading


class Command(BaseCommand):
    help = (
        "Publish SIMULATED IoT sensor readings (demo data only, no real hardware)."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--device",
            action="append",
            dest="devices",
            default=[],
            help="Device ID to simulate (repeatable). Defaults to all registered devices.",
        )
        parser.add_argument(
            "--interval",
            type=float,
            default=10.0,
            help="Seconds between publishing cycles (default: 10).",
        )
        parser.add_argument(
            "--count",
            type=int,
            default=0,
            help="Number of cycles to publish; 0 runs until interrupted (default: 0).",
        )
        parser.add_argument(
            "--direct",
            action="store_true",
            help="Bypass MQTT and ingest directly via the shared ingestion service.",
        )
        parser.add_argument(
            "--seed",
            type=int,
            default=None,
            help="Optional random seed for reproducible simulated output.",
        )

    def handle(self, *args, **options):
        device_ids = options["devices"]
        queryset = IoTDevice.objects.all()
        if device_ids:
            queryset = queryset.filter(device_id__in=device_ids)
            missing = set(device_ids) - set(queryset.values_list("device_id", flat=True))
            if missing:
                raise CommandError(f"Unknown device ID(s): {', '.join(sorted(missing))}")
        devices = list(queryset)
        if not devices:
            raise CommandError(
                "No IoT devices are registered. Create one from the Admin dashboard "
                "or Django admin first."
            )

        direct = options["direct"]
        interval = max(0.2, options["interval"])
        count = options["count"]
        rng = random.Random(options["seed"])

        self.stdout.write(
            self.style.WARNING(
                "SIMULATED DATA: values are randomly generated for demo purposes and "
                "do not come from real sensors."
            )
        )

        client = None
        if not direct:
            client = build_mqtt_client(
                client_id=f"{settings.MQTT_CLIENT_ID}-sim", subscribe=False
            )
            try:
                client.connect(settings.MQTT_HOST, settings.MQTT_PORT, keepalive=30)
                client.loop_start()
            except Exception as exc:
                raise CommandError(
                    f"Could not connect to MQTT broker at {settings.MQTT_HOST}:"
                    f"{settings.MQTT_PORT} ({exc}). Start Mosquitto or use --direct."
                )
            for device in devices:
                info = client.publish(
                    status_topic(device.device_id), json.dumps({"status": "online"}), qos=1
                )
                info.wait_for_publish(timeout=5)
            self.stdout.write(
                f"Publishing to {settings.MQTT_HOST}:{settings.MQTT_PORT} "
                f"under topic prefix '{settings.MQTT_TOPIC_PREFIX}'."
            )
        else:
            for device in devices:
                ingest_status_payload(device.device_id, {"status": "online"})
            self.stdout.write("Ingesting directly (MQTT bypassed, --direct).")

        cycles = 0
        try:
            while count == 0 or cycles < count:
                cycles += 1
                for device in devices:
                    if direct:
                        close_old_connections()
                        device.refresh_from_db()
                    reading = generate_simulated_reading(device, rng)
                    reading["recorded_at"] = timezone.now().isoformat()
                    if direct:
                        readings = ingest_reading_payload(device.device_id, reading)
                        latest = readings[-1]
                        alert_flag = (
                            " [ALERT raised]"
                            if latest.alerts.exists()
                            else ""
                        )
                        self.stdout.write(
                            f"[{cycles}] {device.device_id}: simulated "
                            f"{latest.sensor_type}={latest.value}{(' ' + latest.unit) if latest.unit else ''}"
                            f"{alert_flag}"
                        )
                    else:
                        payload = json.dumps(reading)
                        info = client.publish(
                            readings_topic(device.device_id), payload, qos=1
                        )
                        info.wait_for_publish(timeout=5)
                        self.stdout.write(
                            f"[{cycles}] {device.device_id}: published simulated "
                            f"{reading['sensor_type']}={reading['value']}{(' ' + reading['unit']) if reading['unit'] else ''}"
                        )
                if count == 0 or cycles < count:
                    time.sleep(interval)
        except KeyboardInterrupt:
            self.stdout.write("\nStopped simulator.")
        finally:
            if client is not None:
                try:
                    for device in devices:
                        info = client.publish(
                            status_topic(device.device_id),
                            json.dumps({"status": "offline"}),
                            qos=1,
                        )
                        info.wait_for_publish(timeout=3)
                    client.loop_stop()
                    client.disconnect()
                except Exception:
                    pass
        self.stdout.write(self.style.SUCCESS(f"Simulator finished ({cycles} cycle(s))."))

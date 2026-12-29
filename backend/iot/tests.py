import json
import queue
import random
import threading
import time
from datetime import timedelta
from decimal import Decimal
from io import StringIO

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from config.test_utils import auth_client, make_admin, make_user
from departments.models import Department

from . import mqtt as mqtt_module
from .models import AlertType, DeviceStatus, IoTAlert, IoTDevice, SensorReading
from .mqtt_broker_stub import LocalMqttBroker
from .services import (
    DeviceNotFoundError,
    InvalidPayloadError,
    handle_mqtt_message,
    ingest_reading_payload,
    ingest_status_payload,
    is_device_stale,
    parse_device_topic,
    refresh_stale_devices,
)
from .simulator import generate_simulated_reading, profile_for


class IoTTestBase(TestCase):
    def setUp(self):
        self.department = Department.objects.create(name="Environment", code="ENV")
        self.admin = make_admin()
        self.citizen = make_user("citizen@example.com")
        self.officer = make_user(
            "officer@example.com", role="AUTHORITY", department=self.department
        )
        self.device = IoTDevice.objects.create(
            device_id="AQI-NORTH-01",
            device_name="North Ward Air Sensor",
            device_type="air_quality",
            location="North Ward Park",
            latitude=22.5726,
            longitude=88.3639,
            sensor_type="aqi",
            unit="AQI",
            alert_min=Decimal("20"),
            alert_max=Decimal("150"),
            department=self.department,
        )


class IoTDeviceAPITests(IoTTestBase):
    def test_permissions_for_device_management(self):
        payload = {
            "device_id": "WATER-01",
            "device_name": "Lake Water Level",
            "device_type": "water_level",
            "location": "Lake View",
            "sensor_type": "water_level_cm",
            "unit": "cm",
            "alert_min": 10,
            "alert_max": 200,
        }
        self.assertEqual(APIClient().get("/api/iot/devices/").status_code, 401)

        citizen = auth_client(self.citizen)
        self.assertEqual(citizen.get("/api/iot/devices/").status_code, 403)
        self.assertEqual(
            citizen.post("/api/iot/devices/", payload, format="json").status_code, 403
        )

        officer = auth_client(self.officer)
        self.assertEqual(officer.get("/api/iot/devices/").status_code, 200)
        self.assertEqual(
            officer.post("/api/iot/devices/", payload, format="json").status_code, 403
        )
        self.assertEqual(
            officer.patch(
                f"/api/iot/devices/{self.device.device_id}/",
                {"location": "Hacked"},
                format="json",
            ).status_code,
            403,
        )
        self.assertEqual(
            officer.delete(f"/api/iot/devices/{self.device.device_id}/").status_code, 403
        )

        admin = auth_client(self.admin)
        created = admin.post("/api/iot/devices/", payload, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data["device_id"], "WATER-01")
        self.assertEqual(created.data["status"], "offline")
        self.assertEqual(created.data["department_name"], None)
        self.assertEqual(created.data["unacknowledged_alerts"], 0)

        updated = admin.patch(
            f"/api/iot/devices/{self.device.device_id}/",
            {"location": "North Ward Lake Park", "department": self.department.id},
            format="json",
        )
        self.assertEqual(updated.status_code, 200, updated.data)
        self.assertEqual(updated.data["location"], "North Ward Lake Park")
        self.assertEqual(updated.data["department_name"], "Environment")

        deleted = admin.delete(f"/api/iot/devices/{created.data['device_id']}/")
        self.assertEqual(deleted.status_code, 204)
        self.assertFalse(IoTDevice.objects.filter(device_id="WATER-01").exists())

    def test_device_validation(self):
        admin = auth_client(self.admin)
        base = {
            "device_id": "NEW-01",
            "device_name": "New Device",
            "device_type": "noise",
            "location": "Market Square",
            "sensor_type": "noise_db",
        }
        duplicate = admin.post(
            "/api/iot/devices/", {**base, "device_id": "aqi-north-01"}, format="json"
        )
        self.assertEqual(duplicate.status_code, 400)
        self.assertIn("device_id", duplicate.data)

        bad_range = admin.post(
            "/api/iot/devices/",
            {**base, "alert_min": 100, "alert_max": 10},
            format="json",
        )
        self.assertEqual(bad_range.status_code, 400)
        self.assertIn("alert_min", bad_range.data)

        bad_type = admin.post(
            "/api/iot/devices/", {**base, "device_type": "laser"}, format="json"
        )
        self.assertEqual(bad_type.status_code, 400)
        self.assertIn("device_type", bad_type.data)

        bad_id = admin.post(
            "/api/iot/devices/", {**base, "device_id": "bad id!"}, format="json"
        )
        self.assertEqual(bad_id.status_code, 400)
        self.assertIn("device_id", bad_id.data)

    def test_device_list_filters_and_latest_reading(self):
        ingest_reading_payload(self.device.device_id, {"value": 88.5})
        admin = auth_client(self.admin)

        listing = admin.get("/api/iot/devices/")
        self.assertEqual(listing.data["count"], 1)
        row = listing.data["results"][0]
        self.assertEqual(row["readings_count"], 1)
        self.assertEqual(row["latest_reading"]["value"], 88.5)
        self.assertEqual(row["status"], "online")

        self.assertEqual(admin.get("/api/iot/devices/?status=online").data["count"], 1)
        self.assertEqual(admin.get("/api/iot/devices/?status=offline").data["count"], 0)
        self.assertEqual(admin.get("/api/iot/devices/?device_type=noise").data["count"], 0)
        self.assertEqual(
            admin.get(f"/api/iot/devices/?department={self.department.id}").data["count"], 1
        )
        self.assertEqual(admin.get("/api/iot/devices/?search=North Ward").data["count"], 1)
        self.assertEqual(admin.get("/api/iot/devices/?search=missing").data["count"], 0)

    def test_admin_can_override_device_status(self):
        admin = auth_client(self.admin)
        response = admin.post(
            f"/api/iot/devices/{self.device.device_id}/set-status/",
            {"status": "maintenance"},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["status"], "maintenance")
        self.assertIsNone(response.data["last_seen"])

        invalid = admin.post(
            f"/api/iot/devices/{self.device.device_id}/set-status/",
            {"status": "broken"},
            format="json",
        )
        self.assertEqual(invalid.status_code, 400)


class IoTIngestionTests(IoTTestBase):
    def test_valid_reading_creates_reading_updates_device_and_sets_online(self):
        before = timezone.now()
        readings = ingest_reading_payload(
            self.device.device_id, {"value": 75.25, "recorded_at": before.isoformat()}
        )
        self.assertEqual(len(readings), 1)
        reading = readings[0]
        self.assertEqual(reading.sensor_type, "aqi")
        self.assertEqual(reading.unit, "AQI")
        self.assertEqual(reading.value, Decimal("75.250"))

        self.device.refresh_from_db()
        self.assertEqual(self.device.status, DeviceStatus.ONLINE)
        self.assertIsNotNone(self.device.last_seen)
        self.assertGreaterEqual(self.device.last_seen, before)
        self.assertFalse(IoTAlert.objects.exists())

    def test_threshold_alerts_high_low_and_boundaries(self):
        ingest_reading_payload(self.device.device_id, {"value": 150})
        self.assertFalse(IoTAlert.objects.exists())

        high = ingest_reading_payload(self.device.device_id, {"value": 210.5})
        alert = IoTAlert.objects.get(reading=high[0])
        self.assertEqual(alert.alert_type, AlertType.HIGH)
        self.assertEqual(alert.threshold, Decimal("150"))
        self.assertEqual(alert.value, Decimal("210.5"))
        self.assertIn("above the maximum threshold", alert.message)
        self.assertFalse(alert.is_acknowledged)

        low = ingest_reading_payload(self.device.device_id, {"value": 12})
        alert = IoTAlert.objects.get(reading=low[0])
        self.assertEqual(alert.alert_type, AlertType.LOW)
        self.assertIn("below the minimum threshold", alert.message)
        self.assertEqual(IoTAlert.objects.count(), 2)

    def test_non_primary_sensor_readings_do_not_trigger_primary_thresholds(self):
        readings = ingest_reading_payload(
            self.device.device_id,
            {"sensor_type": "humidity_pct", "value": 999, "unit": "%"},
        )
        self.assertEqual(readings[0].sensor_type, "humidity_pct")
        self.assertEqual(IoTAlert.objects.count(), 0)

    def test_batch_payload_and_atomicity(self):
        payload = {
            "readings": [
                {"value": 50, "recorded_at": "2026-01-01T10:00:00Z"},
                {"value": 60, "recorded_at": "2026-01-01T10:05:00+00:00"},
            ]
        }
        readings = ingest_reading_payload(self.device.device_id, json.dumps(payload))
        self.assertEqual(len(readings), 2)
        self.assertEqual(SensorReading.objects.count(), 2)

        invalid_batch = {
            "readings": [
                {"value": 55},
                {"value": "not-a-number"},
            ]
        }
        with self.assertRaises(InvalidPayloadError):
            ingest_reading_payload(self.device.device_id, json.dumps(invalid_batch))
        # Nothing from the failed batch was stored.
        self.assertEqual(SensorReading.objects.count(), 2)

    def test_invalid_payloads_are_rejected(self):
        cases = [
            b"not json",
            b"",
            b"[]",
            b"{}",
            b'{"value": null}',
            b'{"value": true}',
            b'{"value": "abc"}',
            b'{"value": NaN}',
            b'{"value": 1e30}',
            b'{"readings": []}',
            b'{"readings": "nope"}',
            b'[1, 2]',
            b'{"value": 10, "recorded_at": "yesterday"}',
            b'{"value": 10, "sensor_type": ""}',
            b'{"value": 10, "unit": 123}',
        ]
        for payload in cases:
            with self.subTest(payload=payload):
                with self.assertRaises(InvalidPayloadError):
                    ingest_reading_payload(self.device.device_id, payload)
        self.assertEqual(SensorReading.objects.count(), 0)
        self.device.refresh_from_db()
        self.assertEqual(self.device.status, DeviceStatus.OFFLINE)

        with self.assertRaises(DeviceNotFoundError):
            ingest_reading_payload("UNKNOWN-DEVICE", {"value": 10})

    def test_status_payload_variants(self):
        device = ingest_status_payload(self.device.device_id, {"status": "online"})
        self.assertEqual(device.status, "online")
        self.assertIsNotNone(device.last_seen)
        seen = device.last_seen

        device = ingest_status_payload(self.device.device_id, b"maintenance")
        self.assertEqual(device.status, "maintenance")
        self.assertEqual(device.last_seen, seen)

        device = ingest_status_payload(self.device.device_id, b'{"status": "offline"}')
        self.assertEqual(device.status, "offline")

        for bad in (b"", b"sleeping", b'{"status": 1}', b"[1]", b"{bad json"):
            with self.subTest(payload=bad):
                with self.assertRaises(InvalidPayloadError):
                    ingest_status_payload(self.device.device_id, bad)
        with self.assertRaises(DeviceNotFoundError):
            ingest_status_payload("MISSING", {"status": "online"})

    def test_topic_parsing(self):
        self.assertEqual(
            parse_device_topic("civicpulse/devices/AQI-1/readings", prefix="civicpulse"),
            ("AQI-1", "readings"),
        )
        self.assertEqual(
            parse_device_topic("/civicpulse/devices/AQI-1/status/", prefix="civicpulse"),
            ("AQI-1", "status"),
        )
        self.assertEqual(
            parse_device_topic("devices/AQI-1/readings", prefix=""),
            ("AQI-1", "readings"),
        )
        for topic in (
            "other/devices/AQI-1/readings",
            "civicpulse/devices/AQI-1/unknown",
            "civicpulse/devices/AQI-1/readings/extra",
            "civicpulse/sensors/AQI-1/readings",
            "garbage",
        ):
            self.assertIsNone(parse_device_topic(topic, prefix="civicpulse"), topic)

    def test_handle_mqtt_message_dispatches_and_ignores_unknown_topics(self):
        result = handle_mqtt_message(
            "civicpulse/devices/AQI-NORTH-01/readings", b'{"value": 42}', prefix="civicpulse"
        )
        self.assertEqual(len(result), 1)
        self.assertEqual(SensorReading.objects.count(), 1)

        status = handle_mqtt_message(
            "civicpulse/devices/AQI-NORTH-01/status", b"offline", prefix="civicpulse"
        )
        self.device.refresh_from_db()
        self.assertEqual(status.status, "offline")

        self.assertIsNone(handle_mqtt_message("unrelated/topic", b"{}", prefix="civicpulse"))
        self.assertEqual(SensorReading.objects.count(), 1)

    def test_on_message_wrapper_handles_and_swallows_errors(self):
        class FakeMessage:
            def __init__(self, topic, payload):
                self.topic = topic
                self.payload = payload

        with self.settings(MQTT_TOPIC_PREFIX="civicpulse"):
            mqtt_module.on_message(
                None, None, FakeMessage("civicpulse/devices/AQI-NORTH-01/readings", b'{"value": 33}')
            )
            # Unknown device / malformed payload must not raise out of the callback.
            mqtt_module.on_message(
                None, None, FakeMessage("civicpulse/devices/UNKNOWN/readings", b'{"value": 33}')
            )
            mqtt_module.on_message(
                None, None, FakeMessage("civicpulse/devices/AQI-NORTH-01/readings", b"bad")
            )
            mqtt_module.on_message(None, None, FakeMessage("something/else", b"{}"))
        self.assertEqual(SensorReading.objects.count(), 1)

    def test_stale_device_monitoring(self):
        now = timezone.now()
        ingest_reading_payload(self.device.device_id, {"value": 50})
        self.device.refresh_from_db()
        self.assertFalse(is_device_stale(self.device, timeout_seconds=120, now=now))

        refreshed = refresh_stale_devices(timeout_seconds=120, now=now + timedelta(seconds=121))
        self.assertEqual(refreshed, 1)
        self.device.refresh_from_db()
        self.assertEqual(self.device.status, DeviceStatus.OFFLINE)

        # Devices in maintenance are left untouched by the stale sweep.
        self.device.status = DeviceStatus.MAINTENANCE
        self.device.last_seen = now - timedelta(days=1)
        self.device.save()
        refresh_stale_devices(now=now)
        self.device.refresh_from_db()
        self.assertEqual(self.device.status, DeviceStatus.MAINTENANCE)


class IoTReadingsAlertsAPITests(IoTTestBase):
    def setUp(self):
        super().setUp()
        now = timezone.now()
        ingest_reading_payload(
            self.device.device_id, {"value": 50, "recorded_at": (now - timedelta(hours=5)).isoformat()}
        )
        ingest_reading_payload(
            self.device.device_id, {"value": 60, "recorded_at": (now - timedelta(hours=1)).isoformat()}
        )
        ingest_reading_payload(self.device.device_id, {"value": 250})
        ingest_reading_payload(self.device.device_id, {"value": 5})

    def test_readings_endpoint_supports_filters_and_permissions(self):
        url = f"/api/iot/devices/{self.device.device_id}/readings/"
        self.assertEqual(APIClient().get(url).status_code, 401)
        self.assertEqual(auth_client(self.citizen).get(url).status_code, 403)

        admin = auth_client(self.admin)
        all_readings = admin.get(url)
        self.assertEqual(all_readings.status_code, 200)
        self.assertEqual(all_readings.data["count"], 4)
        values = [row["value"] for row in all_readings.data["results"]]
        self.assertEqual(values[0], 5.0)

        limited = admin.get(f"{url}?limit=2")
        self.assertEqual(limited.data["count"], 2)

        recent = admin.get(f"{url}?hours=2")
        self.assertEqual(recent.data["count"], 3)

        other_sensor = admin.get(f"{url}?sensor_type=humidity_pct")
        self.assertEqual(other_sensor.data["count"], 0)

        officer = auth_client(self.officer)
        self.assertEqual(officer.get(url).status_code, 200)

    def test_alerts_list_and_acknowledgement(self):
        url = "/api/iot/alerts/"
        self.assertEqual(APIClient().get(url).status_code, 401)
        self.assertEqual(auth_client(self.citizen).get(url).status_code, 403)

        officer = auth_client(self.officer)
        listing = officer.get(url)
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 2)
        self.assertEqual(
            officer.get(f"{url}?alert_type={AlertType.LOW}").data["count"], 1
        )
        self.assertEqual(officer.get(f"{url}?is_acknowledged=false").data["count"], 2)
        self.assertEqual(
            officer.get(f"{url}?device={self.device.device_id}").data["count"], 2
        )

        alert_id = listing.data["results"][0]["id"]
        acked = officer.post(f"{url}{alert_id}/acknowledge/")
        self.assertEqual(acked.status_code, 200, acked.data)
        self.assertTrue(acked.data["is_acknowledged"])
        self.assertEqual(acked.data["acknowledged_by_name"], "Officer")
        self.assertIsNotNone(acked.data["acknowledged_at"])

        # Acknowledging twice is idempotent.
        again = officer.post(f"{url}{alert_id}/acknowledge/")
        self.assertEqual(again.status_code, 200)
        self.assertEqual(
            officer.get(f"{url}?is_acknowledged=false").data["count"], 1
        )

        ack_all = officer.post(f"{url}acknowledge-all/")
        self.assertEqual(ack_all.status_code, 200)
        self.assertEqual(ack_all.data["updated"], 1)
        self.assertEqual(officer.get(f"{url}?is_acknowledged=false").data["count"], 0)

        self.assertEqual(
            officer.post(f"{url}999999/acknowledge/").status_code, 404
        )

    def test_stats_endpoint(self):
        url = "/api/iot/stats/"
        self.assertEqual(APIClient().get(url).status_code, 401)
        self.assertEqual(auth_client(self.citizen).get(url).status_code, 403)

        stats = auth_client(self.admin).get(url)
        self.assertEqual(stats.status_code, 200)
        data = stats.data
        self.assertEqual(data["devices_total"], 1)
        self.assertEqual(data["devices_online"], 1)
        self.assertEqual(data["devices_offline"], 0)
        self.assertEqual(data["readings_last_24h"], 4)
        self.assertEqual(data["alerts_total"], 2)
        self.assertEqual(data["alerts_unacknowledged"], 2)
        self.assertEqual(data["data_source"], "simulated")


class SimulatorAndCommandTests(IoTTestBase):
    def test_simulated_reading_is_labelled_and_uses_device_sensor(self):
        self.device.alert_min = None
        self.device.alert_max = None
        self.device.save()
        rng = random.Random(7)
        reading = generate_simulated_reading(self.device, rng)
        self.assertTrue(reading["simulated"])
        self.assertEqual(reading["sensor_type"], "aqi")
        self.assertEqual(reading["unit"], "AQI")
        self.assertIsInstance(reading["value"], float)
        self.assertIn("recorded_at", reading)
        low, high = profile_for("aqi")["range"]
        self.assertGreaterEqual(reading["value"], low)
        self.assertLessEqual(reading["value"], high)

        self.assertEqual(profile_for("water_level_cm")["unit"], "cm")
        self.assertEqual(profile_for("custom_thing", "ppm")["unit"], "ppm")
        self.assertEqual(profile_for("custom_thing")["unit"], "units")

    def test_simulator_exercises_thresholds(self):
        self.device.alert_min = Decimal("1000")
        self.device.alert_max = Decimal("2000")
        self.device.save()
        rng = random.Random(1)
        reading = generate_simulated_reading(self.device, rng)
        self.assertLess(reading["value"], 1000)

        self.device.alert_min = None
        self.device.alert_max = Decimal("2")
        self.device.save()
        reading = generate_simulated_reading(self.device, random.Random(2))
        self.assertGreater(reading["value"], 2)

    def test_direct_simulator_command_stores_labelled_demo_readings(self):
        out = StringIO()
        call_command(
            "simulate_iot_devices",
            "--direct",
            "--count",
            "2",
            "--interval",
            "0.2",
            "--seed",
            "42",
            stdout=out,
        )
        text = out.getvalue()
        self.assertIn("SIMULATED DATA", text)
        self.assertEqual(SensorReading.objects.count(), 2)
        self.device.refresh_from_db()
        self.assertEqual(self.device.status, DeviceStatus.ONLINE)

    def test_simulator_command_errors_without_devices_or_with_unknown_device(self):
        self.device.delete()
        with self.assertRaises(CommandError):
            call_command("simulate_iot_devices", "--direct", "--count", "1")

        IoTDevice.objects.create(
            device_id="DEV-1",
            device_name="Device One",
            device_type="other",
            location="Somewhere",
            sensor_type="reading",
        )
        with self.assertRaises(CommandError):
            call_command(
                "simulate_iot_devices", "--direct", "--count", "1", "--device", "NOPE"
            )

    @override_settings(MQTT_HOST="127.0.0.1", MQTT_PORT=1)
    def test_simulator_command_reports_unreachable_broker(self):
        with self.assertRaises(CommandError):
            call_command(
                "simulate_iot_devices",
                "--count",
                "1",
                "--device",
                self.device.device_id,
            )


class MqttClientTests(TestCase):
    def test_topic_helpers_and_client_configuration(self):
        with override_settings(MQTT_TOPIC_PREFIX="city/", MQTT_USERNAME="", MQTT_USE_TLS=False):
            self.assertEqual(
                mqtt_module.subscription_topics(),
                ["city/devices/+/readings", "city/devices/+/status"],
            )
            self.assertEqual(
                mqtt_module.readings_topic("DEV-1"), "city/devices/DEV-1/readings"
            )
            self.assertEqual(mqtt_module.status_topic("DEV-1"), "city/devices/DEV-1/status")
            client = mqtt_module.build_mqtt_client(client_id="unit-test-client")
            self.assertEqual(client._client_id, b"unit-test-client")
            self.assertIs(client.on_message, mqtt_module.on_message)

            publisher = mqtt_module.build_mqtt_client(
                client_id="unit-test-publisher", subscribe=False
            )
            self.assertIsNone(publisher.on_message)
            self.assertFalse(publisher._civicpulse_subscribe)

    def test_on_connect_subscribes_when_successful(self):
        class FakeReason:
            is_failure = False

        class FakeClient:
            def __init__(self):
                self.subscriptions = None

            def subscribe(self, topics):
                self.subscriptions = topics

        fake = FakeClient()
        mqtt_module.on_connect(fake, None, None, FakeReason(), None)
        self.assertEqual(
            fake.subscriptions,
            [
                ("civicpulse/devices/+/readings", 1),
                ("civicpulse/devices/+/status", 1),
            ],
        )

        class FailedReason:
            is_failure = True

        failed = FakeClient()
        mqtt_module.on_connect(failed, None, None, FailedReason(), None)
        self.assertIsNone(failed.subscriptions)

        publisher = FakeClient()
        publisher._civicpulse_subscribe = False
        mqtt_module.on_connect(publisher, None, None, FakeReason(), None)
        self.assertIsNone(publisher.subscriptions)

    def test_real_paho_round_trip_through_local_broker_stub(self):
        """Publish via Paho -> local broker stub -> subscriber -> production handler."""
        broker = LocalMqttBroker().start()
        self.addCleanup(broker.stop)
        device = IoTDevice.objects.create(
            device_id="NOISE-01",
            device_name="Market Noise Sensor",
            device_type="noise",
            location="Market",
            sensor_type="noise_db",
            unit="dB",
            alert_max=Decimal("70"),
        )
        prefix = "civicpulse-test"
        received = queue.Queue()
        connected = threading.Event()
        original_on_connect = mqtt_module.on_connect

        def tracking_on_connect(client, userdata, flags, reason_code, properties):
            original_on_connect(client, userdata, flags, reason_code, properties)
            if not reason_code.is_failure:
                connected.set()

        with override_settings(
            MQTT_HOST="127.0.0.1", MQTT_PORT=broker.port, MQTT_TOPIC_PREFIX=prefix
        ):
            listener = mqtt_module.build_mqtt_client(client_id="cp-test-listener")
            listener.on_connect = tracking_on_connect
            listener.on_message = lambda c, u, m: received.put((m.topic, m.payload))
            listener.connect("127.0.0.1", broker.port, 30)
            listener.loop_start()
            self.addCleanup(lambda: (listener.loop_stop(), listener.disconnect()))
            self.assertTrue(connected.wait(5), "listener did not connect to broker")
            time.sleep(0.2)

            publisher = mqtt_module.build_mqtt_client(
                client_id="cp-test-publisher", subscribe=False
            )
            publisher.connect("127.0.0.1", broker.port, 30)
            publisher.loop_start()
            self.addCleanup(lambda: (publisher.loop_stop(), publisher.disconnect()))

            info = publisher.publish(
                mqtt_module.readings_topic(device.device_id, prefix=prefix),
                json.dumps({"value": 82.5}),
                qos=1,
            )
            info.wait_for_publish(timeout=5)
            topic, payload = received.get(timeout=5)
            self.assertEqual(topic, f"{prefix}/devices/NOISE-01/readings")

            class FakeMessage:
                def __init__(self, topic, payload):
                    self.topic = topic
                    self.payload = payload

            # Feed the real MQTT-received payload through the production handler.
            mqtt_module.on_message(None, None, FakeMessage(topic, payload))
            reading = SensorReading.objects.get(device=device)
            self.assertEqual(reading.value, Decimal("82.500"))
            self.assertEqual(reading.unit, "dB")
            alert = IoTAlert.objects.get(device=device)
            self.assertEqual(alert.alert_type, AlertType.HIGH)
            self.assertEqual(alert.value, Decimal("82.500"))

            # Status topic round trip.
            info = publisher.publish(
                mqtt_module.status_topic(device.device_id, prefix=prefix),
                json.dumps({"status": "maintenance"}),
                qos=1,
            )
            info.wait_for_publish(timeout=5)
            topic, payload = received.get(timeout=5)
            mqtt_module.on_message(None, None, FakeMessage(topic, payload))
            device.refresh_from_db()
            self.assertEqual(device.status, DeviceStatus.MAINTENANCE)
            self.assertEqual(IoTAlert.objects.count(), 1)


class LocalMqttBrokerStubTests(TestCase):
    def test_topic_matching(self):
        from .mqtt_broker_stub import topic_matches

        self.assertTrue(topic_matches("a/b/c", "a/b/c"))
        self.assertTrue(topic_matches("a/+/c", "a/b/c"))
        self.assertFalse(topic_matches("a/+/c", "a/b/d"))
        self.assertTrue(topic_matches("a/#", "a/b/c/d"))
        self.assertTrue(topic_matches("#", "anything/here"))
        self.assertFalse(topic_matches("a/b", "a/b/c"))

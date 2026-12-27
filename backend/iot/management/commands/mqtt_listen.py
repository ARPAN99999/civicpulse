"""Run the CivicPulse MQTT ingestion listener.

Connects to the configured MQTT broker (e.g. Mosquitto) and stores incoming
sensor readings for registered devices. Requires a running broker; use
``simulate_iot_devices --direct`` for a broker-free local demo.
"""

import logging
import signal
import threading
import time

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import close_old_connections

from iot.mqtt import build_mqtt_client, subscription_topics
from iot.services import refresh_stale_devices

logger = logging.getLogger("iot.mqtt")


class Command(BaseCommand):
    help = "Subscribe to MQTT device topics and ingest sensor readings."

    def add_arguments(self, parser):
        parser.add_argument(
            "--verbose-mqtt",
            action="store_true",
            help="Enable debug logging for MQTT client activity.",
        )

    def handle(self, *args, **options):
        if options["verbose_mqtt"]:
            logging.getLogger("iot").setLevel(logging.DEBUG)
            logging.basicConfig(level=logging.INFO)

        stop_event = threading.Event()
        client = build_mqtt_client()

        def _request_stop(*_args):
            stop_event.set()
            client.disconnect()

        signal.signal(signal.SIGINT, _request_stop)
        signal.signal(signal.SIGTERM, _request_stop)

        def _stale_refresher():
            interval = max(5, min(60, settings.IOT_OFFLINE_AFTER_SECONDS // 2))
            while not stop_event.wait(interval):
                try:
                    close_old_connections()
                    updated = refresh_stale_devices()
                    if updated:
                        logger.info("Marked %s stale device(s) offline.", updated)
                except Exception:
                    logger.exception("Failed to refresh stale IoT devices.")
                finally:
                    close_old_connections()

        refresher = threading.Thread(
            target=_stale_refresher, name="iot-stale-refresher", daemon=True
        )
        refresher.start()

        self.stdout.write(
            f"Connecting to MQTT broker {settings.MQTT_HOST}:{settings.MQTT_PORT} "
            f"(topic prefix '{settings.MQTT_TOPIC_PREFIX}')..."
        )
        self.stdout.write(f"Subscribing to: {', '.join(subscription_topics())}")

        client.connect_async(
            settings.MQTT_HOST, settings.MQTT_PORT, keepalive=settings.MQTT_KEEPALIVE
        )
        try:
            client.loop_forever(retry_first_connection=True)
        except KeyboardInterrupt:
            pass
        finally:
            stop_event.set()
            try:
                client.disconnect()
            except Exception:
                pass
            time.sleep(0.1)
            self.stdout.write("MQTT listener stopped.")

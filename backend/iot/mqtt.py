"""Paho MQTT client wiring for CivicPulse IoT ingestion.

Topic scheme (prefix defaults to ``civicpulse``, configurable with MQTT_TOPIC_PREFIX):
    <prefix>/devices/<device_id>/readings   JSON reading(s)
    <prefix>/devices/<device_id>/status     JSON {"status": "online"|"offline"|"maintenance"}
"""

import logging
import secrets

import paho.mqtt.client as mqtt
from django.conf import settings

from .services import IngestionError, handle_mqtt_message

logger = logging.getLogger(__name__)


def subscription_topics(prefix=None):
    base = (prefix if prefix is not None else settings.MQTT_TOPIC_PREFIX).strip("/")
    return [f"{base}/devices/+/readings", f"{base}/devices/+/status"]


def readings_topic(device_id, prefix=None):
    base = (prefix if prefix is not None else settings.MQTT_TOPIC_PREFIX).strip("/")
    return f"{base}/devices/{device_id}/readings"


def status_topic(device_id, prefix=None):
    base = (prefix if prefix is not None else settings.MQTT_TOPIC_PREFIX).strip("/")
    return f"{base}/devices/{device_id}/status"


def build_mqtt_client(client_id=None, *, subscribe=True):
    """Create a configured Paho client.

    ``subscribe=False`` is used by publisher-only clients (e.g. the simulator)
    so they never receive or process inbound messages.
    """
    identifier = client_id or f"{settings.MQTT_CLIENT_ID}-{secrets.token_hex(3)}"
    client = mqtt.Client(
        mqtt.CallbackAPIVersion.VERSION2,
        client_id=identifier,
        protocol=mqtt.MQTTv311,
        clean_session=True,
    )
    if settings.MQTT_USERNAME:
        client.username_pw_set(settings.MQTT_USERNAME, settings.MQTT_PASSWORD or None)
    if settings.MQTT_USE_TLS:
        client.tls_set()
    client._civicpulse_subscribe = subscribe
    client.on_connect = on_connect
    client.on_disconnect = on_disconnect
    if subscribe:
        client.on_message = on_message
    return client


def on_connect(client, userdata, flags, reason_code, properties):
    failed = getattr(reason_code, "is_failure", None)
    if failed is None:
        failed = reason_code != 0
    if failed:
        logger.error("MQTT connection failed: %s", reason_code)
        return
    if not getattr(client, "_civicpulse_subscribe", True):
        return
    topics = subscription_topics()
    client.subscribe([(topic, 1) for topic in topics])
    logger.info("Connected to MQTT broker; subscribed to %s", ", ".join(topics))


def on_disconnect(client, userdata, disconnect_flags, reason_code, properties):
    logger.warning("Disconnected from MQTT broker: %s", reason_code)


def on_message(client, userdata, message):
    try:
        result = handle_mqtt_message(message.topic, message.payload)
        if result is None:
            logger.debug("Ignored MQTT message on unmanaged topic %s", message.topic)
    except IngestionError as exc:
        logger.warning("Rejected MQTT message on %s: %s", message.topic, exc)
    except Exception:
        logger.exception("Unexpected error handling MQTT message on %s", message.topic)

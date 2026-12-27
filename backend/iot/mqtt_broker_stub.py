"""Tiny in-process MQTT 3.1.1 broker stub for automated tests only.

It implements just enough of the protocol (CONNECT, SUBSCRIBE, UNSUBSCRIBE,
PUBLISH QoS 0/1, PINGREQ, DISCONNECT and ``+``/``#`` wildcard routing) to run a
real Paho client round trip against ``127.0.0.1`` without installing Mosquitto.
It is NOT a production broker.
"""

import socket
import struct
import threading


def _encode_remaining_length(length):
    out = bytearray()
    while True:
        byte = length % 128
        length //= 128
        if length > 0:
            byte |= 0x80
        out.append(byte)
        if length == 0:
            break
    return bytes(out)


def _read_exact(conn, count):
    data = b""
    while len(data) < count:
        chunk = conn.recv(count - len(data))
        if not chunk:
            raise ConnectionError("Client disconnected")
        data += chunk
    return data


def _read_packet(conn):
    first = _read_exact(conn, 1)[0]
    multiplier = 1
    remaining = 0
    while True:
        byte = _read_exact(conn, 1)[0]
        remaining += (byte & 0x7F) * multiplier
        if not byte & 0x80:
            break
        multiplier *= 128
    body = _read_exact(conn, remaining) if remaining else b""
    return first, body


def topic_matches(subscription, topic):
    sub_parts = subscription.split("/")
    topic_parts = topic.split("/")
    for index, sub in enumerate(sub_parts):
        if sub == "#":
            return True
        if index >= len(topic_parts):
            return False
        if sub != "+" and sub != topic_parts[index]:
            return False
    return len(sub_parts) == len(topic_parts)


class LocalMqttBroker:
    """Run ``with LocalMqttBroker() as broker:`` to get ``broker.port``."""

    def __init__(self, host="127.0.0.1"):
        self.host = host
        self._server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self._server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self._server.bind((host, 0))
        self.port = self._server.getsockname()[1]
        self._server.listen(8)
        self._server.settimeout(0.5)
        self._stop = threading.Event()
        self._clients = {}  # socket -> {"subs": set(), "lock": Lock()}
        self._clients_lock = threading.Lock()
        self._threads = []
        self._accept_thread = None

    def start(self):
        self._accept_thread = threading.Thread(target=self._accept_loop, daemon=True)
        self._accept_thread.start()
        return self

    def stop(self):
        self._stop.set()
        try:
            self._server.close()
        except OSError:
            pass
        with self._clients_lock:
            conns = list(self._clients)
        for conn in conns:
            try:
                conn.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
            try:
                conn.close()
            except OSError:
                pass
        if self._accept_thread:
            self._accept_thread.join(timeout=2)
        for thread in self._threads:
            thread.join(timeout=1)

    def __enter__(self):
        return self.start()

    def __exit__(self, *exc_info):
        self.stop()

    def _accept_loop(self):
        while not self._stop.is_set():
            try:
                conn, _ = self._server.accept()
            except socket.timeout:
                continue
            except OSError:
                break
            conn.settimeout(None)
            with self._clients_lock:
                self._clients[conn] = {"subs": set(), "lock": threading.Lock()}
            thread = threading.Thread(target=self._client_loop, args=(conn,), daemon=True)
            self._threads.append(thread)
            thread.start()

    def _send(self, conn, data):
        with self._clients_lock:
            state = self._clients.get(conn)
        if state is None:
            return
        with state["lock"]:
            try:
                conn.sendall(data)
            except OSError:
                pass

    def _client_loop(self, conn):
        try:
            while not self._stop.is_set():
                first, body = _read_packet(conn)
                packet_type = first >> 4
                if packet_type == 1:  # CONNECT
                    self._send(conn, b"\x20\x02\x00\x00")
                elif packet_type == 3:  # PUBLISH
                    self._handle_publish(conn, first, body)
                elif packet_type == 8:  # SUBSCRIBE
                    self._handle_subscribe(conn, body)
                elif packet_type == 10:  # UNSUBSCRIBE
                    packet_id = body[:2]
                    self._handle_unsubscribe(conn, body)
                    self._send(conn, b"\xb0\x02" + packet_id)
                elif packet_type == 12:  # PINGREQ
                    self._send(conn, b"\xd0\x00")
                elif packet_type == 14:  # DISCONNECT
                    break
        except (ConnectionError, OSError):
            pass
        finally:
            with self._clients_lock:
                self._clients.pop(conn, None)
            try:
                conn.close()
            except OSError:
                pass

    def _handle_publish(self, conn, first, body):
        qos = (first >> 1) & 0x03
        topic_len = struct.unpack("!H", body[:2])[0]
        topic = body[2 : 2 + topic_len].decode("utf-8")
        offset = 2 + topic_len
        if qos > 0:
            packet_id = body[offset : offset + 2]
            offset += 2
        else:
            packet_id = None
        payload = body[offset:]
        if qos == 1 and packet_id:
            self._send(conn, b"\x40\x02" + packet_id)
        elif qos == 2 and packet_id:
            self._send(conn, b"\x50\x02" + packet_id)  # PUBREC
        # Forward as QoS 0 to every matching subscriber (including the sender,
        # mirroring a normal broker's behaviour for its own subscriptions).
        encoded_topic = topic.encode("utf-8")
        forward = b"\x30" + _encode_remaining_length(
            2 + len(encoded_topic) + len(payload)
        ) + struct.pack("!H", len(encoded_topic)) + encoded_topic + payload
        with self._clients_lock:
            targets = [
                (c, state)
                for c, state in self._clients.items()
                if any(topic_matches(sub, topic) for sub in state["subs"])
            ]
        for target, _state in targets:
            self._send(target, forward)

    def _handle_subscribe(self, conn, body):
        packet_id = body[:2]
        offset = 2
        codes = []
        topics = []
        while offset < len(body):
            topic_len = struct.unpack("!H", body[offset : offset + 2])[0]
            offset += 2
            topic = body[offset : offset + topic_len].decode("utf-8")
            offset += topic_len
            requested_qos = body[offset]
            offset += 1
            topics.append(topic)
            codes.append(min(requested_qos, 1))
        with self._clients_lock:
            state = self._clients.get(conn)
            if state is not None:
                state["subs"].update(topics)
        payload = packet_id + bytes(codes)
        self._send(conn, b"\x90" + _encode_remaining_length(len(payload)) + payload)

    def _handle_unsubscribe(self, conn, body):
        offset = 2
        topics = []
        while offset < len(body):
            topic_len = struct.unpack("!H", body[offset : offset + 2])[0]
            offset += 2
            topics.append(body[offset : offset + topic_len].decode("utf-8"))
            offset += topic_len
        with self._clients_lock:
            state = self._clients.get(conn)
            if state is not None:
                state["subs"].difference_update(topics)

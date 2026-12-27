from datetime import timedelta

from django.db.models import Count, OuterRef, Q, Subquery
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole, IsAuthorityOrAdmin

from .models import DeviceStatus, DeviceType, IoTAlert, IoTDevice, SensorReading
from .serializers import (
    DeviceStatusUpdateSerializer,
    IoTAlertSerializer,
    IoTDeviceSerializer,
    SensorReadingSerializer,
)


def _devices_with_annotations():
    latest = SensorReading.objects.filter(device=OuterRef("pk")).order_by(
        "-recorded_at", "-id"
    )
    return IoTDevice.objects.select_related("department").annotate(
        readings_total=Count("readings", distinct=True),
        unacknowledged_alerts_count=Count(
            "alerts", filter=Q(alerts__is_acknowledged=False), distinct=True
        ),
        latest_reading_id=Subquery(latest.values("id")[:1]),
    )


class IoTDeviceViewSet(viewsets.ModelViewSet):
    serializer_class = IoTDeviceSerializer
    lookup_field = "device_id"
    lookup_url_kwarg = "device_id"
    queryset = IoTDevice.objects.all()

    def get_permissions(self):
        if self.action in ("list", "retrieve", "readings", "alerts"):
            return [IsAuthenticated(), IsAuthorityOrAdmin()]
        return [IsAuthenticated(), IsAdminRole()]

    def get_queryset(self):
        queryset = _devices_with_annotations()
        params = self.request.query_params

        device_type = params.get("device_type")
        if device_type:
            queryset = queryset.filter(device_type=device_type)

        device_status = params.get("status")
        if device_status:
            queryset = queryset.filter(status=device_status)

        department = params.get("department")
        if department:
            if department.isdigit():
                queryset = queryset.filter(department_id=int(department))
            elif department.lower() in ("none", "unassigned"):
                queryset = queryset.filter(department__isnull=True)

        search = params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(device_id__icontains=search)
                | Q(device_name__icontains=search)
                | Q(location__icontains=search)
                | Q(sensor_type__icontains=search)
            )
        return queryset.order_by("device_name", "device_id")

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        devices = list(page if page is not None else queryset)
        self._attach_latest_readings(devices)
        serializer = self.get_serializer(devices, many=True)
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        self._attach_latest_readings([instance])
        return Response(self.get_serializer(instance).data)

    def _attach_latest_readings(self, devices):
        ids = [reading_id for reading_id in (getattr(d, "latest_reading_id", None) for d in devices) if reading_id]
        readings = {r.id: r for r in SensorReading.objects.filter(id__in=ids)}
        for device in devices:
            device.latest_reading_obj = readings.get(getattr(device, "latest_reading_id", None))

    def perform_create(self, serializer):
        serializer.save(status=DeviceStatus.OFFLINE)

    @action(detail=True, methods=["get"])
    def readings(self, request, device_id=None):
        device = self.get_object()
        queryset = SensorReading.objects.filter(device=device)

        hours = request.query_params.get("hours")
        if hours:
            try:
                hours_value = max(1, min(int(hours), 24 * 30))
                queryset = queryset.filter(
                    recorded_at__gte=timezone.now() - timedelta(hours=hours_value)
                )
            except (TypeError, ValueError):
                pass

        sensor_type = request.query_params.get("sensor_type")
        if sensor_type:
            queryset = queryset.filter(sensor_type=sensor_type.strip().lower())

        try:
            limit = int(request.query_params.get("limit", 100))
        except (TypeError, ValueError):
            limit = 100
        limit = max(1, min(limit, 1000))
        readings = list(queryset.order_by("-recorded_at", "-id")[:limit])
        data = SensorReadingSerializer(readings, many=True).data
        return Response(
            {
                "device_id": device.device_id,
                "count": len(data),
                "results": data,
            }
        )

    @action(detail=True, methods=["get"])
    def alerts(self, request, device_id=None):
        device = self.get_object()
        queryset = IoTAlert.objects.filter(device=device).select_related(
            "acknowledged_by"
        )
        alerts = queryset[:100]
        return Response(
            {
                "device_id": device.device_id,
                "count": len(alerts),
                "results": IoTAlertSerializer(alerts, many=True).data,
            }
        )

    @action(detail=True, methods=["post"], url_path="set-status")
    def set_status(self, request, device_id=None):
        device = self.get_object()
        serializer = DeviceStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_status = serializer.validated_data["status"]
        device.status = new_status
        if new_status == DeviceStatus.ONLINE:
            device.last_seen = timezone.now()
        device.save(update_fields=["status", "last_seen", "updated_at"])
        return Response(self.get_serializer(device).data)


class IoTAlertViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    serializer_class = IoTAlertSerializer
    permission_classes = [IsAuthenticated, IsAuthorityOrAdmin]

    def get_queryset(self):
        queryset = IoTAlert.objects.select_related(
            "device", "acknowledged_by"
        ).order_by("-created_at", "-id")
        params = self.request.query_params

        device = params.get("device")
        if device:
            if device.isdigit():
                queryset = queryset.filter(device_id=int(device))
            else:
                queryset = queryset.filter(device__device_id=device)

        alert_type = params.get("alert_type")
        if alert_type:
            queryset = queryset.filter(alert_type=alert_type)

        is_acknowledged = params.get("is_acknowledged")
        if is_acknowledged is not None:
            queryset = queryset.filter(
                is_acknowledged=is_acknowledged.lower() in ("1", "true", "yes")
            )
        return queryset

    @action(detail=True, methods=["post"], url_path="acknowledge")
    def acknowledge(self, request, pk=None):
        alert = self.get_object()
        if not alert.is_acknowledged:
            alert.is_acknowledged = True
            alert.acknowledged_by = request.user
            alert.acknowledged_at = timezone.now()
            alert.save(
                update_fields=["is_acknowledged", "acknowledged_by", "acknowledged_at"]
            )
        return Response(self.get_serializer(alert).data)

    @action(detail=False, methods=["post"], url_path="acknowledge-all")
    def acknowledge_all(self, request):
        updated = IoTAlert.objects.filter(is_acknowledged=False).update(
            is_acknowledged=True,
            acknowledged_by=request.user,
            acknowledged_at=timezone.now(),
        )
        return Response({"updated": updated})


class IoTStatsView(APIView):
    permission_classes = [IsAuthenticated, IsAuthorityOrAdmin]

    def get(self, request):
        devices = IoTDevice.objects.all()
        status_counts = {
            row["status"]: row["count"]
            for row in devices.order_by().values("status").annotate(count=Count("id"))
        }
        type_counts = {
            row["device_type"]: row["count"]
            for row in devices.order_by().values("device_type").annotate(count=Count("id"))
        }
        day_ago = timezone.now() - timedelta(hours=24)
        unack = IoTAlert.objects.filter(is_acknowledged=False)
        return Response(
            {
                "devices_total": devices.count(),
                "devices_online": status_counts.get(DeviceStatus.ONLINE, 0),
                "devices_offline": status_counts.get(DeviceStatus.OFFLINE, 0),
                "devices_maintenance": status_counts.get(DeviceStatus.MAINTENANCE, 0),
                "devices_by_type": [
                    {
                        "device_type": device_type.value,
                        "label": device_type.label,
                        "count": type_counts.get(device_type.value, 0),
                    }
                    for device_type in DeviceType
                ],
                "readings_last_24h": SensorReading.objects.filter(
                    recorded_at__gte=day_ago
                ).count(),
                "alerts_total": IoTAlert.objects.count(),
                "alerts_unacknowledged": unack.count(),
                "alerts_last_24h": IoTAlert.objects.filter(
                    created_at__gte=day_ago
                ).count(),
                "data_source": "simulated",
                "generated_at": timezone.now().isoformat(),
            }
        )

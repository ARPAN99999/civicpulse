from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import IoTAlertViewSet, IoTDeviceViewSet, IoTStatsView

router = DefaultRouter()
router.register("iot/devices", IoTDeviceViewSet, basename="iot-device")
router.register("iot/alerts", IoTAlertViewSet, basename="iot-alert")

urlpatterns = [
    path("iot/stats/", IoTStatsView.as_view(), name="iot-stats"),
    *router.urls,
]

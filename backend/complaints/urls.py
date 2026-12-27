from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import CategoryViewSet, ComplaintViewSet, PublicMapView

router = DefaultRouter()
router.register("complaints", ComplaintViewSet, basename="complaint")
router.register("categories", CategoryViewSet, basename="category")

urlpatterns = [
    path("complaints/public-map/", PublicMapView.as_view(), name="public-map"),
    *router.urls,
]

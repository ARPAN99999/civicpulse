from django.urls import path

from .views import (
    AreaStatsView,
    DepartmentPerformanceView,
    OverviewView,
    PublicStatsView,
)

urlpatterns = [
    path("analytics/overview/", OverviewView.as_view(), name="analytics-overview"),
    path(
        "analytics/departments/",
        DepartmentPerformanceView.as_view(),
        name="analytics-departments",
    ),
    path("analytics/areas/", AreaStatsView.as_view(), name="analytics-areas"),
    path("public/stats/", PublicStatsView.as_view(), name="public-stats"),
]

from django.db.models import Count, ProtectedError, Q
from rest_framework import status, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from accounts.permissions import IsAdminOrReadOnly

from .models import Department
from .serializers import DepartmentSerializer


class DepartmentViewSet(viewsets.ModelViewSet):
    serializer_class = DepartmentSerializer
    permission_classes = [IsAdminOrReadOnly]

    def get_queryset(self):
        queryset = Department.objects.annotate(
            officers_count=Count(
                "officers", filter=Q(officers__is_active=True), distinct=True
            )
        ).order_by("name")

        is_active = self.request.query_params.get("is_active")
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() in ("1", "true", "yes"))

        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(code__icontains=search)
                | Q(description__icontains=search)
            )
        return queryset

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        try:
            self.perform_destroy(instance)
        except ProtectedError:
            raise ValidationError(
                {
                    "detail": (
                        "This department cannot be deleted because it is referenced by "
                        "existing complaints, officers, or devices. Deactivate it instead."
                    )
                }
            )
        return Response(status=status.HTTP_204_NO_CONTENT)

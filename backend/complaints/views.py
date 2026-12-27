from django.db.models import Count, ProtectedError, Q
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Role
from accounts.permissions import IsAdminOrReadOnly, user_role

from .models import Category, Complaint, Status
from .permissions import IsComplaintOwnerEditable
from .serializers import (
    CategorySerializer,
    ComplaintAssignSerializer,
    ComplaintListSerializer,
    ComplaintSerializer,
    ComplaintStatusUpdateSerializer,
    ComplaintWriteSerializer,
    PublicMapComplaintSerializer,
    ResolutionVerificationSerializer,
)
from .services import (
    assign_complaint,
    filter_complaints,
    update_complaint_status,
    verify_resolution,
    visible_complaints,
)


class CategoryViewSet(viewsets.ModelViewSet):
    serializer_class = CategorySerializer
    permission_classes = [IsAdminOrReadOnly]
    pagination_class = None

    def get_permissions(self):
        # Active categories are public reference data (used by the public map
        # filter and complaint forms). Mutations stay administrator-only.
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [permission() for permission in self.permission_classes]

    def get_queryset(self):
        queryset = (
            Category.objects.select_related("default_department")
            .annotate(complaint_count=Count("complaints"))
            .order_by("name")
        )
        role = user_role(getattr(self.request, "user", None))
        if role != Role.ADMIN:
            queryset = queryset.filter(is_active=True)
        else:
            is_active = self.request.query_params.get("is_active")
            if is_active is not None:
                queryset = queryset.filter(
                    is_active=is_active.lower() in ("1", "true", "yes")
                )
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search) | Q(description__icontains=search)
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
                        "This category cannot be deleted because complaints reference it. "
                        "Deactivate it instead."
                    )
                }
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class ComplaintViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    lookup_field = "complaint_id"
    lookup_url_kwarg = "complaint_id"
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = visible_complaints(self.request.user).select_related(
            "citizen",
            "category",
            "department",
            "assigned_officer",
            "assigned_officer__department",
        )
        if self.action == "list":
            queryset = filter_complaints(
                queryset, self.request.query_params, self.request.user
            )
        elif self.action == "retrieve":
            queryset = queryset.prefetch_related("history__actor")
        return queryset

    def get_permissions(self):
        if self.action in ("update", "partial_update"):
            return [IsAuthenticated(), IsComplaintOwnerEditable()]
        return [IsAuthenticated()]

    def get_serializer_class(self):
        if self.action == "list":
            return ComplaintListSerializer
        if self.action in ("create", "update", "partial_update"):
            return ComplaintWriteSerializer
        if self.action == "assign":
            return ComplaintAssignSerializer
        if self.action == "update_status":
            return ComplaintStatusUpdateSerializer
        if self.action == "verify":
            return ResolutionVerificationSerializer
        return ComplaintSerializer

    def create(self, request, *args, **kwargs):
        serializer = ComplaintWriteSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        serializer.is_valid(raise_exception=True)
        complaint = serializer.save()
        return Response(
            ComplaintSerializer(complaint, context=self.get_serializer_context()).data,
            status=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = ComplaintWriteSerializer(
            instance,
            data=request.data,
            partial=partial,
            context=self.get_serializer_context(),
        )
        serializer.is_valid(raise_exception=True)
        complaint = serializer.save()
        return Response(
            ComplaintSerializer(complaint, context=self.get_serializer_context()).data
        )

    @action(detail=True, methods=["post"])
    def assign(self, request, complaint_id=None):
        if user_role(request.user) != Role.ADMIN:
            raise PermissionDenied("Only administrators can assign complaints.")
        complaint = self.get_object()
        serializer = ComplaintAssignSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        complaint = assign_complaint(complaint, request.user, **serializer.validated_data)
        return Response(
            ComplaintSerializer(complaint, context=self.get_serializer_context()).data
        )

    @action(detail=True, methods=["post"], url_path="update-status")
    def update_status(self, request, complaint_id=None):
        complaint = self.get_object()
        serializer = ComplaintStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        complaint = update_complaint_status(
            complaint,
            request.user,
            to_status=serializer.validated_data["status"],
            note=serializer.validated_data.get("note", ""),
            resolution_photo=serializer.validated_data.get("resolution_photo"),
        )
        return Response(
            ComplaintSerializer(complaint, context=self.get_serializer_context()).data
        )

    @action(detail=True, methods=["post"])
    def verify(self, request, complaint_id=None):
        complaint = self.get_object()
        serializer = ResolutionVerificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        complaint = verify_resolution(
            complaint,
            request.user,
            action=serializer.validated_data["action"],
            note=serializer.validated_data.get("note", ""),
        )
        return Response(
            ComplaintSerializer(complaint, context=self.get_serializer_context()).data
        )


class PublicMapView(APIView):
    """Public, read-only complaint markers for the transparency map (no personal data)."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        queryset = (
            Complaint.objects.exclude(status=Status.REJECTED)
            .select_related("category")
            .order_by("-created_at")
        )
        status_param = request.query_params.get("status")
        if status_param:
            requested = [s.strip().upper() for s in status_param.split(",") if s.strip()]
            valid = [s for s in requested if s in Status.values]
            if valid:
                queryset = queryset.filter(status__in=valid)

        category = request.query_params.get("category")
        if category:
            if category.isdigit():
                queryset = queryset.filter(category_id=int(category))
            else:
                queryset = queryset.filter(category__slug=category)

        complaints = list(queryset[:500])
        data = PublicMapComplaintSerializer(
            complaints, many=True, context={"request": request}
        ).data
        return Response({"count": len(data), "results": data})

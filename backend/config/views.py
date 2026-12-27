from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@api_view(["GET"])
@permission_classes([AllowAny])
def health_check(request):
    """Liveness probe that confirms the backend is up and serving requests."""
    return Response({"status": "ok", "service": "civicpulse-api"})

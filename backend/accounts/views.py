from django.conf import settings
from rest_framework import mixins, status, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)
from rest_framework_simplejwt.tokens import RefreshToken

from notifications.models import NotificationType
from notifications.services import notify

from .models import User
from .permissions import IsAdminRole
from .serializers import (
    AdminUserSerializer,
    ChangePasswordSerializer,
    CivicPulseTokenObtainPairSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    UserSerializer,
)


class PublicEndpointAuthenticator:
    """No-op authenticator for public auth endpoints.

    It never authenticates the request (credentials on login/register/refresh/
    logout are ignored), but it gives DRF a ``WWW-Authenticate`` header so
    authentication failures return HTTP 401 instead of 403.
    """

    def authenticate(self, request):
        return None

    def authenticate_header(self, request):
        return "Bearer"


PUBLIC_AUTH_CLASSES = [PublicEndpointAuthenticator]


def _set_refresh_cookie(response, refresh_token):
    max_age = int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds())
    response.set_cookie(
        settings.JWT_REFRESH_COOKIE_NAME,
        str(refresh_token),
        max_age=max_age,
        path=settings.JWT_REFRESH_COOKIE_PATH,
        httponly=True,
        secure=settings.JWT_REFRESH_COOKIE_SECURE,
        samesite="Lax",
    )


def _clear_refresh_cookie(response):
    response.delete_cookie(
        settings.JWT_REFRESH_COOKIE_NAME,
        path=settings.JWT_REFRESH_COOKIE_PATH,
        samesite="Lax",
    )


def _blacklist_user_tokens(user):
    for outstanding in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=outstanding)


class RegisterView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = PUBLIC_AUTH_CLASSES

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        notify(
            recipient=user,
            notification_type=NotificationType.SYSTEM,
            title="Welcome to CivicPulse",
            message=(
                "Your citizen account is ready. You can now report civic issues, "
                "track their progress, and verify resolutions."
            ),
        )

        refresh = RefreshToken.for_user(user)
        response = Response(
            {"user": UserSerializer(user).data, "access": str(refresh.access_token)},
            status=status.HTTP_201_CREATED,
        )
        _set_refresh_cookie(response, refresh)
        return response


class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = PUBLIC_AUTH_CLASSES

    def post(self, request):
        serializer = CivicPulseTokenObtainPairSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        refresh = data.pop("refresh")
        response = Response({"access": data["access"], "user": data["user"]})
        _set_refresh_cookie(response, refresh)
        return response


class RefreshView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = PUBLIC_AUTH_CLASSES

    def post(self, request):
        raw_token = request.COOKIES.get(settings.JWT_REFRESH_COOKIE_NAME)
        if not raw_token:
            return Response(
                {"detail": "No refresh token was provided."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        try:
            refresh = RefreshToken(raw_token)
            serializer = TokenRefreshSerializer(data={"refresh": raw_token})
            serializer.is_valid(raise_exception=True)
        except (TokenError, InvalidToken):
            response = Response(
                {"detail": "Your session has expired. Please sign in again."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            _clear_refresh_cookie(response)
            return response

        user = User.objects.filter(pk=refresh["user_id"], is_active=True).first()
        if user is None:
            response = Response(
                {"detail": "Your account is no longer active."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            _clear_refresh_cookie(response)
            return response

        data = serializer.validated_data
        response = Response(
            {"access": data["access"], "user": UserSerializer(user).data}
        )
        _set_refresh_cookie(response, data.get("refresh", raw_token))
        return response


class LogoutView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = PUBLIC_AUTH_CLASSES

    def post(self, request):
        raw_token = request.COOKIES.get(settings.JWT_REFRESH_COOKIE_NAME)
        if raw_token:
            try:
                RefreshToken(raw_token).blacklist()
            except TokenError:
                pass
        response = Response(status=status.HTTP_204_NO_CONTENT)
        _clear_refresh_cookie(response)
        return response


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(
            request.user, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSerializer(request.user).data)


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        user = request.user
        if not user.check_password(serializer.validated_data["current_password"]):
            raise ValidationError({"current_password": "Current password is incorrect."})

        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        _blacklist_user_tokens(user)

        response = Response(
            {"detail": "Password updated successfully. Please sign in again."}
        )
        _clear_refresh_cookie(response)
        return response


class AdminUserViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Administrator-only user management (no hard deletes; deactivate instead)."""

    serializer_class = AdminUserSerializer
    permission_classes = [IsAdminRole]

    def get_queryset(self):
        queryset = User.objects.select_related("department").order_by("-date_joined")
        params = self.request.query_params

        role = params.get("role")
        if role:
            queryset = queryset.filter(role=role.upper())

        department = params.get("department")
        if department:
            if department.lower() in ("none", "null"):
                queryset = queryset.filter(department__isnull=True)
            elif department.isdigit():
                queryset = queryset.filter(department_id=int(department))

        is_active = params.get("is_active")
        if is_active is not None:
            queryset = queryset.filter(
                is_active=is_active.lower() in ("1", "true", "yes")
            )

        search = params.get("search", "").strip()
        if search:
            from django.db.models import Q

            queryset = queryset.filter(
                Q(email__icontains=search)
                | Q(full_name__icontains=search)
                | Q(phone__icontains=search)
            )
        return queryset

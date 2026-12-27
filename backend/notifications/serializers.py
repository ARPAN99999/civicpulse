from rest_framework import serializers

from .models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    notification_type_display = serializers.CharField(
        source="get_notification_type_display", read_only=True
    )
    complaint = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = [
            "id",
            "notification_type",
            "notification_type_display",
            "title",
            "message",
            "complaint",
            "is_read",
            "created_at",
        ]
        read_only_fields = fields

    def get_complaint(self, obj):
        if not obj.complaint_id:
            return None
        return {
            "id": obj.complaint_id,
            "complaint_id": obj.complaint.complaint_id,
            "title": obj.complaint.title,
        }

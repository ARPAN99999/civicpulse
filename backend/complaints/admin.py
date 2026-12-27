from django.contrib import admin

from .models import Category, Complaint, ComplaintHistory


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "color", "icon", "default_department", "is_active")
    list_filter = ("is_active", "default_department")
    search_fields = ("name", "description")
    prepopulated_fields = {"slug": ("name",)}


class ComplaintHistoryInline(admin.TabularInline):
    model = ComplaintHistory
    extra = 0
    readonly_fields = ("actor", "event", "from_status", "to_status", "note", "created_at")
    can_delete = False


@admin.register(Complaint)
class ComplaintAdmin(admin.ModelAdmin):
    list_display = (
        "complaint_id",
        "title",
        "citizen",
        "category",
        "status",
        "priority",
        "department",
        "assigned_officer",
        "created_at",
    )
    list_filter = ("status", "priority", "category", "department")
    search_fields = ("complaint_id", "title", "description", "address", "area", "citizen__email")
    readonly_fields = ("complaint_id", "created_at", "updated_at")
    inlines = [ComplaintHistoryInline]
    ordering = ("-created_at",)

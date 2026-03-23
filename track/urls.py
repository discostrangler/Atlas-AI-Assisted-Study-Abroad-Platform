"""Track API URL configuration."""
from django.urls import path

from . import views

urlpatterns = [
    path("applications/overview", views.api_applications_overview),
    path("applications/<int:app_id>", views.api_application_detail),
    path("shortlist", views.api_add_shortlist),
    path("shortlist/<int:program_id>", views.api_remove_shortlist),
    path("applications", views.api_create_application),
    path("applications/<int:app_id>/status", views.api_update_status),
    path("applications/<int:app_id>/documents", views.api_application_documents),
    path("applications/<int:app_id>/documents/upload", views.api_upload_document_to_application),
    path("applications/<int:app_id>/documents/<int:mapping_id>", views.api_unmap_document),
    path("timeline/overview", views.api_timeline_overview),
    path("tasks/<int:task_id>/toggle", views.api_toggle_task),
    path("documents/<int:doc_id>/versions", views.api_add_version),
    path("documents/<int:doc_id>/versions/<int:version_id>", views.api_delete_version),
    path("planning/overview", views.api_planning_overview),
    path("planning/generate", views.api_planning_generate),
    path("planning/export.ics", views.api_planning_export_ics),
]

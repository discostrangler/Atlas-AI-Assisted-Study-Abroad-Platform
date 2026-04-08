from django.urls import path

from . import views

urlpatterns = [
    path("tabs/discovery", views.discovery_page),
    path("tabs/applications", views.applications_page),
    path("tabs/timeline", views.timeline_page),
    path("tabs/documents", views.documents_page),
    path("applications/<int:app_id>/documents", views.application_documents_fragment),
    path("api/discovery/rank", views.api_discovery_rank),
    path("api/discovery/summary", views.api_discovery_summary),
    path("api/compare/assistant", views.api_compare_assistant),
    path("api/shortlist", views.api_add_to_shortlist),
    path("api/shortlist/<int:program_id>", views.api_remove_from_shortlist),
    path("api/programs", views.api_programs),
    path("api/programs/<int:program_id>", views.api_program_detail),
    path("api/applications/overview", views.api_applications_overview),
    path("api/applications", views.api_create_application),
    path("api/applications/<int:app_id>", views.api_application_detail),
    path("api/applications/<int:app_id>/status", views.api_update_application_status),
    path("api/timeline/overview", views.api_timeline_overview),
    path("api/milestones/<int:milestone_id>/status", views.api_update_milestone_status),
    path("api/tasks/<int:task_id>/toggle", views.api_toggle_task),
    path("api/documents", views.api_create_document),
    path("api/documents/<int:doc_id>/versions", views.api_add_document_version),
    path("api/documents/<int:doc_id>/versions/<int:version_id>", views.api_document_version_detail),
    path("api/applications/<int:app_id>/documents/upload", views.api_upload_document_to_application),
    path("api/applications/<int:app_id>/documents", views.api_application_documents),
    path("api/applications/<int:app_id>/documents/<int:mapping_id>", views.api_unmap_document),
]

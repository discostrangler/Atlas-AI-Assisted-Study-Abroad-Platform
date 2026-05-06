from django.urls import path

from . import sprint7_views, templates_views, views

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
    path("api/applications/<int:app_id>/missing-documents", sprint7_views.api_application_missing_documents),
    path("api/timeline/overview", views.api_timeline_overview),
    path("api/milestones/<int:milestone_id>/status", views.api_update_milestone_status),
    path("api/tasks/<int:task_id>/toggle", views.api_toggle_task),
    path("api/documents", views.api_create_document),
    path("api/documents/<int:doc_id>/versions", views.api_add_document_version),
    path("api/documents/<int:doc_id>/versions/<int:version_id>", views.api_document_version_detail),
    path("api/applications/<int:app_id>/documents/upload", views.api_upload_document_to_application),
    path("api/applications/<int:app_id>/documents", views.api_application_documents),
    path("api/applications/<int:app_id>/documents/<int:mapping_id>", views.api_unmap_document),
    # Sprint 7: student-facing aggregations
    path("api/student/alerts", sprint7_views.api_student_alerts),
    path("api/student/offers", sprint7_views.api_student_offers),
    path("api/student/cost-comparison", sprint7_views.api_student_cost_comparison),
    # Sprint 7: calendar subscription (token-based, anonymous serve)
    path("api/calendar/feed-url", sprint7_views.api_calendar_feed_url),
    path("api/calendar/feed-rotate", sprint7_views.api_calendar_feed_rotate),
    path("api/calendar/feed/<str:token>.ics", sprint7_views.api_calendar_feed_serve),
    # Sprint 7: admin requirement templates
    path("api/admin/templates", templates_views.api_templates_list_create),
    path("api/admin/templates/<int:template_id>", templates_views.api_template_detail),
    path("api/admin/templates/<int:template_id>/clone", templates_views.api_template_clone),
    path("api/recruiter/listings/<int:listing_id>/apply-template", templates_views.api_apply_template_to_listing),
]

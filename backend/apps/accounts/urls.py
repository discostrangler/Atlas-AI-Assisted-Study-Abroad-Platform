from django.urls import path

from . import (
    import_url_view,
    recruiter_application_decision,
    recruiter_application_rubric,
    recruiter_application_update,
    recruiter_applications_list,
    recruiter_dashboard,
    recruiter_details,
    recruiter_settings,
    views,
)

urlpatterns = [
    path("api/onboarding/student", views.api_student_onboarding),
    path("api/onboarding/recruiter", views.api_recruiter_onboarding),
    path("api/onboarding/admin", views.api_admin_onboarding),
    path("api/auth/login", views.api_login),
    path("api/auth/logout", views.api_logout),
    path("api/auth/me", views.api_me),
    path("api/admin/users", views.api_admin_users),
    path("api/admin/users/<int:user_id>", views.api_admin_user_detail),
    path("api/profiles/<int:user_id>", views.api_profile_by_user),
    path("api/profiles/<int:user_id>/photo", views.api_profile_photo),
    path("api/profiles/by-email/<path:email>", views.api_profile_by_email),
    path("api/recruiter/postings", recruiter_details.api_recruiter_application_details),
    path("api/recruiter/postings/<int:posting_id>", recruiter_details.api_recruiter_application_detail_item),
    path("api/recruiter/import-url", import_url_view.api_recruiter_import_url),
    path(
        "api/recruiter/applications/<int:app_id>/decision",
        recruiter_application_decision.api_recruiter_application_decision,
    ),
    path(
        "api/recruiter/applications/<int:app_id>/rubric",
        recruiter_application_rubric.api_recruiter_application_rubric,
    ),
    path(
        "api/recruiter/applications/<int:app_id>",
        recruiter_application_update.api_recruiter_application_update,
    ),
    path("api/recruiter/applications", recruiter_applications_list.api_recruiter_applications),
    path("api/recruiter/dashboard/summary", recruiter_dashboard.api_recruiter_dashboard_summary),
    path("api/recruiter/settings/branding", recruiter_settings.api_recruiter_branding),
    path("api/recruiter/settings/notifications", recruiter_settings.api_recruiter_notifications),
    path("api/recruiter/settings/team", recruiter_settings.api_recruiter_team),
    path("api/recruiter/settings/team/<int:invite_id>", recruiter_settings.api_recruiter_team_detail),
    path("api/recruiter/settings/api-keys", recruiter_settings.api_recruiter_api_keys),
    path("api/recruiter/settings/api-keys/<int:key_id>", recruiter_settings.api_recruiter_api_key_detail),
]

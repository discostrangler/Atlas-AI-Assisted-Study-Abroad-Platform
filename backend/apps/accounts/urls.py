from django.urls import path

from . import import_url_view, recruiter_application_decision, recruiter_details, views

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
]

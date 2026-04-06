from django.urls import path

from . import recruiter_details, views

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
    path("api/recruiter/application-details", recruiter_details.api_recruiter_application_details),
    path("api/recruiter/application-details/<int:detail_id>", recruiter_details.api_recruiter_application_detail_item),
]

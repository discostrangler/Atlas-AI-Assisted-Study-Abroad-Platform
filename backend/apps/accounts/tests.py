from urllib.parse import quote

from django.test import TestCase
from django.core.files.uploadedfile import SimpleUploadedFile

from .models import AccountProfile, RecruiterProfile, StudentProfile


class AccountsApiTests(TestCase):
    def test_student_onboarding_sets_session_and_me(self):
        payload = {
            "email": "student1@example.com",
            "full_name": "Student One",
            "role": "student",
            "citizenship": "Canada",
            "current_education": "Bachelor",
            "target_degrees": ["Master's", "Doctorate (PhD)"],
            "target_country": "United Kingdom",
        }
        create_response = self.client.post("/api/onboarding/student", data=payload, content_type="application/json")
        self.assertEqual(create_response.status_code, 201)

        me_response = self.client.get("/api/auth/me")
        self.assertEqual(me_response.status_code, 200)
        self.assertEqual(me_response.json()["role"], "student")

    def test_login_by_email_and_logout(self):
        self.client.post(
            "/api/onboarding/recruiter",
            data={
                "email": "recruiter1@example.com",
                "full_name": "Recruiter One",
                "role": "recruiter",
                "university_name": "Atlas University",
                "job_title": "Admissions Manager",
                "department": "Admissions",
                "work_email": "admissions@atlas.edu",
            },
            content_type="application/json",
        )
        self.client.post("/api/auth/logout", data="{}", content_type="application/json")

        login_response = self.client.post(
            "/api/auth/login",
            data={"email": "recruiter1@example.com"},
            content_type="application/json",
        )
        self.assertEqual(login_response.status_code, 200)

        me_response = self.client.get("/api/auth/me")
        self.assertEqual(me_response.status_code, 200)
        self.assertEqual(me_response.json()["role"], "recruiter")

        logout_response = self.client.post("/api/auth/logout", data="{}", content_type="application/json")
        self.assertEqual(logout_response.status_code, 200)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

    def test_login_not_found_returns_404(self):
        response = self.client.post(
            "/api/auth/login",
            data={"email": "not-exist@example.com"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["detail"], "User not found")

    def test_recruiter_lookup_by_email_and_patch(self):
        create_response = self.client.post(
            "/api/onboarding/recruiter",
            data={
                "email": "recruiter2@example.com",
                "full_name": "Recruiter Two",
                "role": "recruiter",
                "university_name": "North School",
            },
            content_type="application/json",
        )
        self.assertEqual(create_response.status_code, 201)
        user_id = create_response.json()["id"]

        email_lookup = quote("recruiter2@example.com", safe="")
        lookup_response = self.client.get(f"/api/profiles/by-email/{email_lookup}")
        self.assertEqual(lookup_response.status_code, 200)

        patch_response = self.client.patch(
            f"/api/profiles/{user_id}",
            data={"job_title": "Director"},
            content_type="application/json",
        )
        self.assertEqual(patch_response.status_code, 200)
        self.assertEqual(patch_response.json()["profile"]["job_title"], "Director")

    def test_model_records_created(self):
        self.client.post(
            "/api/onboarding/student",
            data={
                "email": "student2@example.com",
                "full_name": "Student Two",
                "role": "student",
                "citizenship": "United States",
                "current_education": "Master",
                "target_degrees": ["Doctorate (PhD)"],
                "target_country": "Canada",
            },
            content_type="application/json",
        )
        self.client.post(
            "/api/onboarding/recruiter",
            data={
                "email": "recruiter3@example.com",
                "full_name": "Recruiter Three",
                "role": "recruiter",
                "university_name": "North School",
            },
            content_type="application/json",
        )

        self.assertEqual(AccountProfile.objects.count(), 2)
        self.assertEqual(StudentProfile.objects.count(), 1)
        self.assertEqual(RecruiterProfile.objects.count(), 1)

    def test_upload_profile_photo(self):
        create_response = self.client.post(
            "/api/onboarding/student",
            data={
                "email": "student-photo@example.com",
                "full_name": "Student Photo",
                "role": "student",
                "citizenship": "United States",
                "current_education": "Bachelor",
                "target_degrees": ["Master's"],
                "target_country": "Canada",
            },
            content_type="application/json",
        )
        user_id = create_response.json()["id"]
        file_obj = SimpleUploadedFile("avatar.png", b"\x89PNG\r\n\x1a\nfakepng", content_type="image/png")
        upload_response = self.client.post(f"/api/profiles/{user_id}/photo", data={"file": file_obj})
        self.assertEqual(upload_response.status_code, 200)
        self.assertIn("photo_url", upload_response.json())

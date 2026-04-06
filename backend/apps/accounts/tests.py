import json
from urllib.parse import quote

from django.test import TestCase
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.tracking.models import Application
from apps.tracking.services import ensure_demo_data

from .models import AccountProfile, RecruiterApplicationDetail, RecruiterProfile, StudentProfile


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

    def test_admin_onboarding_sets_session_and_me(self):
        create_response = self.client.post(
            "/api/onboarding/admin",
            data={
                "email": "admin1@example.com",
                "full_name": "Admin One",
                "role": "admin",
            },
            content_type="application/json",
        )
        self.assertEqual(create_response.status_code, 201)

        me_response = self.client.get("/api/auth/me")
        self.assertEqual(me_response.status_code, 200)
        self.assertEqual(me_response.json()["role"], "admin")
        self.assertEqual(me_response.json()["profile"], {})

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

    def test_profile_requires_authenticated_owner(self):
        create_response = self.client.post(
            "/api/onboarding/student",
            data={
                "email": "student-secure@example.com",
                "full_name": "Student Secure",
                "role": "student",
                "citizenship": "Canada",
                "current_education": "Bachelor",
                "target_degrees": ["Master's"],
                "target_country": "United Kingdom",
            },
            content_type="application/json",
        )
        user_id = create_response.json()["id"]

        self.client.post("/api/auth/logout", data="{}", content_type="application/json")
        unauthenticated_response = self.client.get(f"/api/profiles/{user_id}")
        self.assertEqual(unauthenticated_response.status_code, 401)

    def test_profile_forbidden_for_other_user(self):
        student_response = self.client.post(
            "/api/onboarding/student",
            data={
                "email": "student-owned@example.com",
                "full_name": "Student Owned",
                "role": "student",
                "citizenship": "Canada",
                "current_education": "Bachelor",
                "target_degrees": ["Master's"],
                "target_country": "United Kingdom",
            },
            content_type="application/json",
        )
        student_user_id = student_response.json()["id"]

        self.client.post("/api/auth/logout", data="{}", content_type="application/json")
        self.client.post(
            "/api/onboarding/recruiter",
            data={
                "email": "recruiter-secure@example.com",
                "full_name": "Recruiter Secure",
                "role": "recruiter",
                "university_name": "North School",
            },
            content_type="application/json",
        )

        forbidden_response = self.client.get(f"/api/profiles/{student_user_id}")
        self.assertEqual(forbidden_response.status_code, 403)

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
        self.client.post(
            "/api/onboarding/admin",
            data={
                "email": "admin2@example.com",
                "full_name": "Admin Two",
                "role": "admin",
            },
            content_type="application/json",
        )

        self.assertEqual(AccountProfile.objects.count(), 3)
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

    def test_recruiter_application_details_crud(self):
        self.client.post(
            "/api/onboarding/recruiter",
            data={
                "email": "recruiter-detail@example.com",
                "full_name": "Recruiter Detail",
                "role": "recruiter",
                "university_name": "Detail Tech",
            },
            content_type="application/json",
        )
        self.assertEqual(self.client.get("/api/recruiter/postings").status_code, 200)
        self.assertEqual(self.client.get("/api/recruiter/postings").json(), [])

        pdf = SimpleUploadedFile("req.pdf", b"%PDF-1.4", content_type="application/pdf")
        create = self.client.post(
            "/api/recruiter/postings",
            data={"title": "Checklist", "program_name": "MSc CS", "body": "Do this", "file": pdf},
        )
        self.assertEqual(create.status_code, 201)
        detail_id = create.json()["id"]
        self.assertEqual(create.json()["title"], "Checklist")
        self.assertTrue(create.json()["attachment_url"])

        list_res = self.client.get("/api/recruiter/postings")
        self.assertEqual(len(list_res.json()), 1)

        patch = self.client.patch(
            f"/api/recruiter/postings/{detail_id}",
            data={"title": "Checklist v2", "body": "Updated"},
            content_type="application/json",
        )
        self.assertEqual(patch.status_code, 200)
        self.assertEqual(patch.json()["title"], "Checklist v2")

        clear = self.client.patch(
            f"/api/recruiter/postings/{detail_id}",
            data={"clear_attachment": True},
            content_type="application/json",
        )
        self.assertEqual(clear.status_code, 200)
        self.assertEqual(clear.json()["attachment_url"], "")

        self.assertEqual(self.client.delete(f"/api/recruiter/postings/{detail_id}").status_code, 200)
        self.assertEqual(RecruiterApplicationDetail.objects.count(), 0)

    def test_recruiter_application_details_requires_recruiter_role(self):
        """Middleware RBAC: only recruiter sessions may hit recruiter APIs."""
        self.client.post(
            "/api/onboarding/student",
            data={
                "email": "student-no-recruiter-api@example.com",
                "full_name": "Student No Recruiter",
                "role": "student",
                "citizenship": "United States",
                "current_education": "Bachelor",
                "target_degrees": ["Master's"],
                "target_country": "Canada",
            },
            content_type="application/json",
        )
        res = self.client.get("/api/recruiter/postings")
        self.assertEqual(res.status_code, 403)
        self.assertIn("allowed_roles", res.json())

    def test_recruiter_import_url_rejects_internal_host(self):
        self.client.post(
            "/api/onboarding/recruiter",
            data={
                "email": "recruiter-import@example.com",
                "full_name": "Recruiter Import",
                "role": "recruiter",
                "university_name": "Import U",
            },
            content_type="application/json",
        )
        res = self.client.post(
            "/api/recruiter/import-url",
            data='{"url": "http://127.0.0.1:8000/"}',
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("detail", res.json())

    def test_recruiter_import_url_requires_recruiter(self):
        self.client.post(
            "/api/onboarding/student",
            data={
                "email": "student-no-import@example.com",
                "full_name": "Student",
                "role": "student",
                "citizenship": "United States",
                "current_education": "Bachelor",
                "target_degrees": ["Master's"],
                "target_country": "Canada",
            },
            content_type="application/json",
        )
        res = self.client.post(
            "/api/recruiter/import-url",
            data='{"url": "https://example.com/"}',
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 403)

    def test_recruiter_application_decision_updates_status_and_outcome(self):
        ensure_demo_data()
        self.client.post(
            "/api/onboarding/recruiter",
            data={
                "email": "recruiter-decision@example.com",
                "full_name": "Recruiter Decision",
                "role": "recruiter",
                "university_name": "Decision U",
            },
            content_type="application/json",
        )
        app = Application.objects.order_by("id").first()
        self.assertIsNotNone(app)
        res = self.client.patch(
            f"/api/recruiter/applications/{app.id}/decision",
            data=json.dumps({"decision": "admit"}),
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["status"], "decision")
        self.assertEqual(body["decision_outcome"], "admit")
        app.refresh_from_db()
        self.assertEqual(app.status, "decision")
        self.assertEqual(app.decision_outcome, "admit")

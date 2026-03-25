from django.test import TestCase

from .models import Application, Task
from .services import ensure_demo_data


class TrackingPageTests(TestCase):
    def setUp(self):
        ensure_demo_data()

    def _signup_student(self):
        response = self.client.post(
            "/api/onboarding/student",
            data={
                "email": "student-tracking@example.com",
                "full_name": "Tracking Student",
                "role": "student",
                "citizenship": "Canada",
                "current_education": "Bachelor",
                "target_degrees": ["Master's"],
                "target_country": "United Kingdom",
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        return response.json()["id"]

    def _signup_recruiter(self):
        response = self.client.post(
            "/api/onboarding/recruiter",
            data={
                "email": "recruiter-tracking@example.com",
                "full_name": "Tracking Recruiter",
                "role": "recruiter",
                "university_name": "Atlas University",
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        return response.json()["id"]

    def test_tracking_pages_redirect_to_frontend(self):
        for path in (
            "/tabs/discovery",
            "/tabs/applications",
            "/tabs/timeline",
            "/tabs/documents",
        ):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 302)
                self.assertTrue(response["Location"].startswith("http://127.0.0.1:5173"))

    def test_tracking_api_requires_student_role(self):
        unauthenticated = self.client.get("/api/applications/overview")
        self.assertEqual(unauthenticated.status_code, 401)

        self._signup_recruiter()
        forbidden = self.client.get("/api/applications/overview")
        self.assertEqual(forbidden.status_code, 403)

    def test_application_creation_and_task_toggle(self):
        user_id = self._signup_student()
        applications_before = Application.objects.count()
        create_response = self.client.post(
            "/api/applications",
            data='{"program_id": 3}',
            content_type="application/json",
        )
        self.assertEqual(create_response.status_code, 200)
        self.assertEqual(Application.objects.count(), applications_before + 1)

        task = Task.objects.filter(milestone__application__user_id=user_id).order_by("id").first()
        self.assertIsNotNone(task)
        toggle_response = self.client.post(f"/api/tasks/{task.id}/toggle")
        self.assertEqual(toggle_response.status_code, 200)
        task.refresh_from_db()
        self.assertTrue(toggle_response.json()["completed"])
        self.assertTrue(task.completed)

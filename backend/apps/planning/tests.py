from django.contrib.auth import get_user_model
from django.test import TestCase

from apps.tracking.models import Program
from apps.tracking.services import create_application
from apps.planning.services import PLAN_CACHE, get_saved_plan
from apps.accounts.tests import _inject_password

User = get_user_model()


class PlanningApiTests(TestCase):
    def setUp(self):
        _inject_password(self.client)

    def _signup_student(self):
        response = self.client.post(
            "/api/onboarding/student",
            data={
                "email": "student-planning@example.com",
                "full_name": "Planning Student",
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
                "email": "recruiter-planning@example.com",
                "full_name": "Planning Recruiter",
                "role": "recruiter",
                "university_name": "Atlas University",
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)

    def _create_application(self, user_id):
        program = Program.objects.create(
            name="MSc Data Science",
            university="Atlas University",
            country="Canada",
            major="Data Science",
            intake_term="Fall 2027",
        )
        application = create_application(User.objects.get(id=user_id), program.id)
        return str(application.id)

    def test_planning_overview_requires_student_role(self):
        response = self.client.get("/api/planning/overview")
        self.assertEqual(response.status_code, 401)

        self._signup_recruiter()
        forbidden = self.client.get("/api/planning/overview")
        self.assertEqual(forbidden.status_code, 403)

    def test_planning_overview_renders_for_student(self):
        user_id = self._signup_student()
        application_id = self._create_application(user_id)
        response = self.client.get("/api/planning/overview")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertIn("applications", payload)
        self.assertIn("planner_backend", payload)
        self.assertEqual(payload["applications"][0]["id"], application_id)
        self.assertIn("progress", payload["applications"][0])

    def test_invalid_planning_resource_returns_not_found(self):
        user_id = self._signup_student()
        self._create_application(user_id)
        response = self.client.post(
            "/api/planning/generate",
            data='{"application_id":"does-not-exist","pace":"balanced"}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 404)

    def test_planning_assistant_requires_student_role(self):
        response = self.client.post(
            "/api/planning/assistant",
            data='{"application_id":"1","pace":"balanced","question":"Explain the plan","plan_items":[]}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 401)

        self._signup_recruiter()
        forbidden = self.client.post(
            "/api/planning/assistant",
            data='{"application_id":"1","pace":"balanced","question":"Explain the plan","plan_items":[]}',
            content_type="application/json",
        )
        self.assertEqual(forbidden.status_code, 403)

    def test_planning_assistant_requires_question(self):
        user_id = self._signup_student()
        application_id = self._create_application(user_id)
        response = self.client.post(
            "/api/planning/assistant",
            data=f'{{"application_id":"{application_id}","pace":"balanced","question":"","plan_items":[]}}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], "Question is required")

    def test_current_plan_not_found_before_generation(self):
        user_id = self._signup_student()
        application_id = self._create_application(user_id)
        response = self.client.get(f"/api/planning/current?application_id={application_id}&pace=balanced")
        self.assertEqual(response.status_code, 404)

    def test_save_plan_requires_existing_generated_plan(self):
        user_id = self._signup_student()
        application_id = self._create_application(user_id)
        response = self.client.post(
            "/api/planning/save",
            data=f'{{"application_id":"{application_id}","pace":"balanced","plan_items":[]}}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 404)

    def test_get_saved_plan_falls_back_to_latest_plan_for_application(self):
        user_id = self._signup_student()
        application_id = self._create_application(user_id)
        user = User.objects.get(id=user_id)
        cache_key = (user.id, application_id, "steady")
        PLAN_CACHE[cache_key] = {
            "application_id": application_id,
            "application_label": "Atlas University - MSc Data Science",
            "pace": {"key": "steady", "label": "Steady"},
            "generated_at": "2026-03-31T22:00:00+00:00",
            "planner_backend": {"provider": "gemini", "model": "gemini-2.5-flash", "cache_hit": False},
            "summary": "Saved test plan",
            "reasoning": ["Reason one", "Reason two"],
            "risk_assessment": [],
            "logic_summary": [],
            "plan_items": [],
        }
        try:
            fallback = get_saved_plan(user, application_id, "balanced")
            self.assertIsNotNone(fallback)
            self.assertEqual(fallback["pace"]["key"], "steady")
        finally:
            PLAN_CACHE.pop(cache_key, None)

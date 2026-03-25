from django.test import TestCase


class PlanningApiTests(TestCase):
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

    def test_planning_overview_requires_student_role(self):
        response = self.client.get("/api/planning/overview")
        self.assertEqual(response.status_code, 401)

        self._signup_recruiter()
        forbidden = self.client.get("/api/planning/overview")
        self.assertEqual(forbidden.status_code, 403)

    def test_planning_overview_renders_for_student(self):
        self._signup_student()
        response = self.client.get("/api/planning/overview")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertIn("applications", payload)
        self.assertIn("planner_backend", payload)

    def test_invalid_planning_resource_returns_not_found(self):
        self._signup_student()
        response = self.client.post(
            "/api/planning/generate",
            data='{"application_id":"does-not-exist","pace":"balanced"}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 404)

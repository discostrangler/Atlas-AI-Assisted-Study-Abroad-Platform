from django.test import TestCase


class PlanningApiTests(TestCase):
    def test_planning_overview_renders(self):
        response = self.client.get("/api/planning/overview")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertIn("applications", payload)
        self.assertIn("planner_backend", payload)

    def test_invalid_planning_resource_returns_not_found(self):
        response = self.client.post(
            "/api/planning/generate",
            data='{"application_id":"does-not-exist","pace":"balanced"}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 404)

from django.test import TestCase

from .models import Application, Task
from .services import ensure_demo_data


class TrackingPageTests(TestCase):
    def setUp(self):
        ensure_demo_data()

    def test_tracking_pages_render(self):
        for path in (
            "/tabs/discovery",
            "/tabs/applications",
            "/tabs/timeline",
            "/tabs/documents",
        ):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)

    def test_application_creation_and_task_toggle(self):
        applications_before = Application.objects.count()
        create_response = self.client.post(
            "/api/applications",
            data='{"program_id": 3}',
            content_type="application/json",
        )
        self.assertEqual(create_response.status_code, 200)
        self.assertEqual(Application.objects.count(), applications_before + 1)

        task = Task.objects.order_by("id").first()
        self.assertIsNotNone(task)
        toggle_response = self.client.post(f"/api/tasks/{task.id}/toggle")
        self.assertEqual(toggle_response.status_code, 200)
        task.refresh_from_db()
        self.assertTrue(toggle_response.json()["completed"])
        self.assertTrue(task.completed)

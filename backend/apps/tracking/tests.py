from django.test import TestCase
from django.contrib.auth import get_user_model
from unittest.mock import patch

from .models import Application, Program, Shortlist, Task
from .services import ensure_demo_data

User = get_user_model()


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

    def _login_superuser(self):
        admin = User.objects.create_superuser(
            username="admin",
            email="admin@example.com",
            password="pass123456",
        )
        self.client.force_login(admin)
        return admin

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

    def test_programs_api_recruiter_can_create_and_manage_own_program(self):
        recruiter_id = self._signup_recruiter()

        create_response = self.client.post(
            "/api/programs",
            data={
                "name": "MSc Robotics",
                "university": "Atlas University",
                "country": "Canada",
                "city": "Toronto",
                "major": "Robotics",
                "degree_level": "Master's",
                "duration_years": 1,
                "duration_months": 6,
                "intake_season": "Fall",
                "intake_year": 2027,
                "deadline": "2027-01-31",
                "english_requirement": "IELTS 6.5",
            },
            content_type="application/json",
        )
        self.assertEqual(create_response.status_code, 201)
        program_id = create_response.json()["id"]
        self.assertEqual(create_response.json()["created_by_user_id"], recruiter_id)
        self.assertTrue(create_response.json()["is_active"])

        patch_response = self.client.patch(
            f"/api/programs/{program_id}",
            data={"major": "Autonomous Systems"},
            content_type="application/json",
        )
        self.assertEqual(patch_response.status_code, 200)
        self.assertEqual(patch_response.json()["major"], "Autonomous Systems")

        delete_response = self.client.delete(f"/api/programs/{program_id}")
        self.assertEqual(delete_response.status_code, 200)
        self.assertFalse(delete_response.json()["is_active"])

        activate_response = self.client.patch(
            f"/api/programs/{program_id}",
            data={"is_active": True},
            content_type="application/json",
        )
        self.assertEqual(activate_response.status_code, 200)
        self.assertTrue(activate_response.json()["is_active"])

        hard_delete_response = self.client.delete(f"/api/programs/{program_id}?hard=1")
        self.assertEqual(hard_delete_response.status_code, 200)
        self.assertTrue(hard_delete_response.json()["deleted"])
        self.assertFalse(Program.objects.filter(id=program_id).exists())

    def test_programs_api_admin_can_manage_any_program(self):
        self._signup_recruiter()
        program = Program.objects.create(
            name="MS Information Systems",
            university="Atlas University",
            country="USA",
            major="Information Systems",
            intake_term="Spring 2028",
        )

        self.client.post("/api/auth/logout", data="{}", content_type="application/json")
        self._login_superuser()

        patch_response = self.client.patch(
            f"/api/programs/{program.id}",
            data={"country": "United States"},
            content_type="application/json",
        )
        self.assertEqual(patch_response.status_code, 200)
        self.assertEqual(patch_response.json()["country"], "United States")

    def test_inactive_program_cannot_be_shortlisted(self):
        self._signup_student()
        inactive_program = Program.objects.create(
            name="MSc ML",
            university="Old University",
            country="UK",
            is_active=False,
        )
        response = self.client.post(
            "/api/shortlist",
            data={"program_id": inactive_program.id},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 404)
        self.assertFalse(Shortlist.objects.filter(program=inactive_program).exists())

    @patch("apps.tracking.views.generate_discovery_chat_reply")
    def test_discovery_summary_endpoint_returns_ai_payload(self, mock_generate_discovery_chat_reply):
        mock_generate_discovery_chat_reply.return_value = {
            "reply": "These programs fit the current search direction because they stay close to the active filters while preserving stronger overall match quality.",
            "follow_up_suggestions": [
                "Which one is best for my budget?",
                "Which one has the strongest internship path?",
            ],
            "program_reasons": [
                {
                    "program_id": "ubc-mscs",
                    "title": "MSc Computer Science at UBC",
                    "reason": "This option balances fit, scholarship support, and internship visibility.",
                }
            ],
        }

        response = self.client.post(
            "/api/discovery/summary",
            data={
                "user_profile": {"target_country": "Canada"},
                "filters": {"country": "Canada", "sortBy": "match"},
                "programs": [
                    {
                        "id": "ubc-mscs",
                        "program": "MSc Computer Science",
                        "university": "University of British Columbia",
                        "country": "Canada",
                    }
                ],
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertIn("fit the current search direction", response.json()["reply"])
        mock_generate_discovery_chat_reply.assert_called_once()

    def test_discovery_summary_endpoint_requires_programs(self):
        response = self.client.post(
            "/api/discovery/summary",
            data={"user_profile": {}, "filters": {}, "programs": []},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], "At least one recommended program is required")

    @patch("apps.tracking.views.generate_compare_chat_reply")
    def test_compare_assistant_endpoint_returns_ai_payload(self, mock_generate_compare_chat_reply):
        mock_generate_compare_chat_reply.return_value = {
            "reply": "These compared programs differ mainly on cost, internship upside, and deadline pressure.",
            "follow_up_suggestions": [
                "Which one gives me the best ROI?",
                "Which one looks safest for deadlines?",
            ],
            "program_callouts": [
                {
                    "program_id": "ubc-mscs",
                    "title": "MSc Computer Science at UBC",
                    "takeaway": "Strong all-around option with visible internship support but not the cheapest one.",
                }
            ],
        }

        response = self.client.post(
            "/api/compare/assistant",
            data={
                "user_profile": {"target_country": "Canada"},
                "programs": [
                    {
                        "id": "ubc-mscs",
                        "program": "MSc Computer Science",
                        "university": "University of British Columbia",
                    },
                    {
                        "id": "utwente-cs",
                        "program": "MSc Computer Science",
                        "university": "University of Twente",
                    },
                ],
                "question": "Which one is the strongest overall option?",
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertIn("deadline", response.json()["reply"])
        mock_generate_compare_chat_reply.assert_called_once()

    def test_compare_assistant_endpoint_requires_two_programs(self):
        response = self.client.post(
            "/api/compare/assistant",
            data={"user_profile": {}, "programs": [{"id": "only-one"}], "question": "Compare these"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], "At least two compared programs are required")

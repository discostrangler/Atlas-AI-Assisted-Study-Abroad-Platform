import json
import os
from unittest.mock import patch

from django.test import TestCase
from django.contrib.auth import get_user_model

from apps.accounts.tests import _inject_password

from .models import Application, Program, Shortlist, Task
from .services import ensure_demo_data

User = get_user_model()


class TrackingPageTests(TestCase):
    def setUp(self):
        ensure_demo_data()
        _inject_password(self.client)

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
        active_program = (
            Program.objects.filter(is_active=True)
            .exclude(application__user_id=user_id)
            .order_by("id")
            .first()
        )
        self.assertIsNotNone(active_program, "ensure_demo_data should seed active programs")
        create_response = self.client.post(
            "/api/applications",
            data=json.dumps({"program_id": active_program.id}),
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

    def test_discovery_summary_requires_student_role(self):
        response = self.client.post(
            "/api/discovery/summary",
            data='{"question":"Why these picks?","programs":[{"id":1,"program":"MSc CS","university":"Atlas","country":"Canada"}]}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 401)

        self._signup_recruiter()
        forbidden = self.client.post(
            "/api/discovery/summary",
            data='{"question":"Why these picks?","programs":[{"id":1,"program":"MSc CS","university":"Atlas","country":"Canada"}]}',
            content_type="application/json",
        )
        self.assertEqual(forbidden.status_code, 403)

    def test_discovery_summary_requires_question(self):
        self._signup_student()
        response = self.client.post(
            "/api/discovery/summary",
            data='{"question":"","programs":[{"id":1,"program":"MSc CS","university":"Atlas","country":"Canada"}]}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], "Question is required")

    @patch.dict(os.environ, {}, clear=True)
    def test_discovery_summary_reports_missing_api_key(self):
        self._signup_student()
        response = self.client.post(
            "/api/discovery/summary",
            data='{"question":"Why these picks?","programs":[{"id":1,"program":"MSc CS","university":"Atlas","country":"Canada"}]}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 503)
        self.assertIn("GEMINI_API_KEY", response.json()["detail"])

    def test_discovery_rank_requires_programs(self):
        self._signup_student()
        response = self.client.post(
            "/api/discovery/rank",
            data='{"programs":[],"filters":{"tuitionMax":200000}}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], "At least one candidate program is required")

    @patch("apps.tracking.views.rank_discovery_programs")
    def test_discovery_rank_returns_ranked_programs(self, mock_rank_discovery_programs):
        self._signup_student()
        mock_rank_discovery_programs.return_value = {
            "summary": "These picks stay aligned with your country and budget preferences.",
            "ranked_programs": [
                {"program_id": 2, "match_score": 91, "reason": "Best fit overall.", "cautions": []},
                {"program_id": 1, "match_score": 84, "reason": "Strong backup option.", "cautions": ["Deadline is sooner."]},
            ],
        }

        response = self.client.post(
            "/api/discovery/rank",
            data="""
            {
              "filters":{"tuitionMax":200000,"country":"All"},
              "programs":[
                {"id":1,"program":"MSc CS","university":"Atlas","country":"Canada","tuition":32000,"livingCost":18000},
                {"id":2,"program":"MSc AI","university":"Atlas","country":"UK","tuition":35000,"livingCost":20000}
              ]
            }
            """,
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["ranked_programs"][0]["program_id"], 2)
        self.assertEqual(payload["ranked_programs"][0]["match_score"], 91)
        mock_rank_discovery_programs.assert_called_once()

    @patch("apps.tracking.views.ask_discovery_summary")
    def test_discovery_summary_returns_structured_payload(self, mock_ask_discovery_summary):
        self._signup_student()
        mock_ask_discovery_summary.return_value = {
            "reply": "These picks surface because they stay inside your budget ceiling and keep internship options open.",
            "follow_up_suggestions": ["Which one is strongest for internships?"],
            "program_reasons": [{"program_id": 1, "reason": "Lower tuition with strong fit to your target degree."}],
        }

        response = self.client.post(
            "/api/discovery/summary",
            data="""
            {
              "question":"Why were these recommended?",
              "filters":{"tuitionMax":40000,"internshipOnly":true},
              "programs":[{"id":1,"program":"MSc CS","university":"Atlas","country":"Canada","tuition":32000,"livingCost":18000}]
            }
            """,
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["program_reasons"][0]["program_id"], 1)
        self.assertIn("internship", payload["follow_up_suggestions"][0].lower())
        mock_ask_discovery_summary.assert_called_once()

    def test_compare_assistant_requires_question(self):
        self._signup_student()
        response = self.client.post(
            "/api/compare/assistant",
            data='{"question":"","programs":[{"id":1,"program":"MSc CS","university":"Atlas","country":"Canada"}]}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], "Question is required")

    @patch("apps.tracking.views.ask_compare_assistant")
    def test_compare_assistant_returns_structured_payload(self, mock_ask_compare_assistant):
        self._signup_student()
        mock_ask_compare_assistant.return_value = {
            "reply": "Program A looks safer on budget, while Program B has the stronger internship upside.",
            "follow_up_suggestions": ["Which deadline is easier to absorb?"],
            "program_callouts": [{"program_id": 2, "label": "Internship upside", "callout": "This option explicitly includes internships."}],
        }

        response = self.client.post(
            "/api/compare/assistant",
            data="""
            {
              "question":"Compare these for internship upside",
              "programs":[
                {"id":1,"program":"MSc CS","university":"Atlas","country":"Canada","tuition":32000,"livingCost":18000,"internship":false},
                {"id":2,"program":"MSc AI","university":"Atlas","country":"UK","tuition":35000,"livingCost":20000,"internship":true}
              ]
            }
            """,
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["program_callouts"][0]["label"], "Internship upside")
        self.assertIn("deadline", payload["follow_up_suggestions"][0].lower())
        mock_ask_compare_assistant.assert_called_once()

from __future__ import annotations

import sqlite3
import tempfile
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase

from .models import AccountProfile, RecruiterProfile, StudentProfile

User = get_user_model()


class IdentityMigrationCommandTests(TestCase):
    def _build_source_db(self) -> Path:
        temp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        db_path = Path(temp.name)
        temp.close()

        conn = sqlite3.connect(str(db_path))
        cur = conn.cursor()
        cur.execute(
            """
            CREATE TABLE users (
                id INTEGER PRIMARY KEY,
                email VARCHAR(255) NOT NULL,
                full_name VARCHAR(255) NOT NULL,
                role VARCHAR(50) NOT NULL,
                is_active BOOLEAN NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE student_profiles (
                id INTEGER PRIMARY KEY,
                user_id INTEGER NOT NULL UNIQUE,
                citizenship VARCHAR(100),
                current_education VARCHAR(255),
                target_degree VARCHAR(100),
                target_country VARCHAR(100)
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE recruiter_profiles (
                id INTEGER PRIMARY KEY,
                user_id INTEGER NOT NULL UNIQUE,
                university_name VARCHAR(255) NOT NULL,
                job_title VARCHAR(255),
                department VARCHAR(255),
                work_email VARCHAR(255)
            )
            """
        )
        cur.execute(
            """
            INSERT INTO users (id, email, full_name, role, is_active)
            VALUES
                (1, 'legacy-student@example.com', 'Legacy Student', 'student', 1),
                (2, 'legacy-recruiter@example.com', 'Legacy Recruiter', 'recruiter', 1)
            """
        )
        cur.execute(
            """
            INSERT INTO student_profiles (id, user_id, citizenship, current_education, target_degree, target_country)
            VALUES (10, 1, 'Canada', 'Bachelor', 'Master''s', 'United Kingdom')
            """
        )
        cur.execute(
            """
            INSERT INTO recruiter_profiles (id, user_id, university_name, job_title, department, work_email)
            VALUES (20, 2, 'Atlas University', 'Admissions Manager', 'Admissions', 'recruiter@atlas.edu')
            """
        )
        conn.commit()
        conn.close()
        return db_path

    def test_dry_run_does_not_write(self):
        source_db = self._build_source_db()
        self.addCleanup(lambda: source_db.unlink(missing_ok=True))

        call_command("migrate_identity_data", source_db=str(source_db), dry_run=True)

        self.assertEqual(User.objects.count(), 0)
        self.assertEqual(AccountProfile.objects.count(), 0)
        self.assertEqual(StudentProfile.objects.count(), 0)
        self.assertEqual(RecruiterProfile.objects.count(), 0)

    def test_migration_creates_profiles_and_is_idempotent(self):
        source_db = self._build_source_db()
        self.addCleanup(lambda: source_db.unlink(missing_ok=True))

        call_command("migrate_identity_data", source_db=str(source_db))
        call_command("migrate_identity_data", source_db=str(source_db))

        self.assertEqual(User.objects.filter(email="legacy-student@example.com").count(), 1)
        self.assertEqual(User.objects.filter(email="legacy-recruiter@example.com").count(), 1)
        self.assertEqual(AccountProfile.objects.count(), 2)
        self.assertEqual(StudentProfile.objects.count(), 1)
        self.assertEqual(RecruiterProfile.objects.count(), 1)

        student = AccountProfile.objects.get(user__email="legacy-student@example.com")
        self.assertEqual(student.role, "student")
        self.assertEqual(student.student_profile.target_degrees, ["Master's"])

        recruiter = AccountProfile.objects.get(user__email="legacy-recruiter@example.com")
        self.assertEqual(recruiter.role, "recruiter")
        self.assertEqual(recruiter.recruiter_profile.university_name, "Atlas University")

    def test_limit_migrates_subset(self):
        source_db = self._build_source_db()
        self.addCleanup(lambda: source_db.unlink(missing_ok=True))

        call_command("migrate_identity_data", source_db=str(source_db), limit=1)

        self.assertEqual(AccountProfile.objects.count(), 1)
        self.assertEqual(StudentProfile.objects.count(), 1)
        self.assertEqual(RecruiterProfile.objects.count(), 0)

    def test_invalid_role_and_empty_email_are_skipped(self):
        source_db = self._build_source_db()
        conn = sqlite3.connect(str(source_db))
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO users (id, email, full_name, role, is_active)
            VALUES
                (3, '', 'No Email', 'student', 1),
                (4, 'invalid-role@example.com', 'Invalid Role', 'guest', 1)
            """
        )
        conn.commit()
        conn.close()
        self.addCleanup(lambda: source_db.unlink(missing_ok=True))

        call_command("migrate_identity_data", source_db=str(source_db))

        self.assertEqual(User.objects.filter(email="").count(), 0)
        self.assertEqual(User.objects.filter(email="invalid-role@example.com").count(), 0)
        self.assertEqual(AccountProfile.objects.count(), 2)

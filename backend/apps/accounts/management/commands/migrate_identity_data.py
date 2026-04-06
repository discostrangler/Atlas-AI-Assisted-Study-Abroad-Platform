from __future__ import annotations

import sqlite3
from dataclasses import dataclass
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.accounts.models import AccountProfile, RecruiterProfile, StudentProfile, UserRole

User = get_user_model()


@dataclass
class SourceIdentityRow:
    source_user_id: int
    email: str
    full_name: str
    role: str
    is_active: bool
    citizenship: str | None
    current_education: str | None
    target_degree: str | None
    target_country: str | None
    university_name: str | None
    job_title: str | None
    department: str | None
    work_email: str | None


class Command(BaseCommand):
    help = "Migrate legacy identity data from sqlite users/student_profiles/recruiter_profiles into auth_user + accounts_*."

    def add_arguments(self, parser):
        parser.add_argument("--source-db", required=True, help="Path to source sqlite DB (legacy atlas_abroad.db)")
        parser.add_argument("--dry-run", action="store_true", help="Preview migration without writing data")
        parser.add_argument("--limit", type=int, default=None, help="Limit number of source users for trial runs")

    def handle(self, *args, **options):
        source_db = Path(options["source_db"]).expanduser().resolve()
        dry_run: bool = options["dry_run"]
        limit: int | None = options["limit"]

        if not source_db.exists():
            raise CommandError(f"Source DB not found: {source_db}")
        if limit is not None and limit <= 0:
            raise CommandError("--limit must be > 0")

        rows = self._load_source_rows(source_db=source_db, limit=limit)
        if not rows:
            self.stdout.write(self.style.WARNING("No source rows found."))
            return

        counters = {
            "scanned": 0,
            "skipped_missing_email": 0,
            "skipped_invalid_role": 0,
            "users_created": 0,
            "users_updated": 0,
            "account_profiles_created": 0,
            "account_profiles_updated": 0,
            "student_profiles_created": 0,
            "student_profiles_updated": 0,
            "recruiter_profiles_created": 0,
            "recruiter_profiles_updated": 0,
        }

        conflicts: list[str] = []

        self.stdout.write(
            f"Starting identity migration from {source_db} | rows={len(rows)} | dry_run={dry_run} | limit={limit or 'none'}"
        )

        if dry_run:
            for row in rows:
                self._process_row(row=row, dry_run=True, counters=counters, conflicts=conflicts)
        else:
            with transaction.atomic():
                for row in rows:
                    self._process_row(row=row, dry_run=False, counters=counters, conflicts=conflicts)

        self.stdout.write("Migration summary:")
        for key, value in counters.items():
            self.stdout.write(f"  {key}: {value}")

        if conflicts:
            self.stdout.write(self.style.WARNING("Conflicts / warnings:"))
            for item in conflicts:
                self.stdout.write(f"  - {item}")
        else:
            self.stdout.write("No conflicts detected.")

    def _load_source_rows(self, *, source_db: Path, limit: int | None) -> list[SourceIdentityRow]:
        try:
            conn = sqlite3.connect(str(source_db))
        except sqlite3.Error as exc:
            raise CommandError(f"Failed to open sqlite DB: {exc}") from exc

        query = """
            SELECT
                u.id,
                COALESCE(u.email, ''),
                COALESCE(u.full_name, ''),
                COALESCE(u.role, ''),
                COALESCE(u.is_active, 1),
                sp.citizenship,
                sp.current_education,
                sp.target_degree,
                sp.target_country,
                rp.university_name,
                rp.job_title,
                rp.department,
                rp.work_email
            FROM users u
            LEFT JOIN student_profiles sp ON sp.user_id = u.id
            LEFT JOIN recruiter_profiles rp ON rp.user_id = u.id
            ORDER BY u.id ASC
        """
        params: tuple = ()
        if limit is not None:
            query += " LIMIT ?"
            params = (limit,)

        try:
            cur = conn.cursor()
            cur.execute(query, params)
            raw_rows = cur.fetchall()
        except sqlite3.Error as exc:
            raise CommandError(
                "Failed reading source tables. Expected users/student_profiles/recruiter_profiles in source DB."
            ) from exc
        finally:
            conn.close()

        rows: list[SourceIdentityRow] = []
        for raw in raw_rows:
            rows.append(
                SourceIdentityRow(
                    source_user_id=int(raw[0]),
                    email=(raw[1] or "").strip(),
                    full_name=(raw[2] or "").strip(),
                    role=(raw[3] or "").strip().lower(),
                    is_active=bool(raw[4]),
                    citizenship=self._clean_optional(raw[5]),
                    current_education=self._clean_optional(raw[6]),
                    target_degree=self._clean_optional(raw[7]),
                    target_country=self._clean_optional(raw[8]),
                    university_name=self._clean_optional(raw[9]),
                    job_title=self._clean_optional(raw[10]),
                    department=self._clean_optional(raw[11]),
                    work_email=self._clean_optional(raw[12]),
                )
            )
        return rows

    def _process_row(self, *, row: SourceIdentityRow, dry_run: bool, counters: dict[str, int], conflicts: list[str]):
        counters["scanned"] += 1

        email = row.email.lower().strip()
        if not email:
            counters["skipped_missing_email"] += 1
            conflicts.append(f"source_user_id={row.source_user_id}: missing email, skipped")
            return

        if row.role not in (UserRole.STUDENT, UserRole.RECRUITER):
            counters["skipped_invalid_role"] += 1
            conflicts.append(f"source_user_id={row.source_user_id}: invalid role='{row.role}', skipped")
            return

        auth_user = User.objects.filter(email__iexact=email).first()
        created_user = False
        if not auth_user:
            created_user = True
            if not dry_run:
                first_name, last_name = self._split_name(row.full_name)
                username = self._build_unique_username(email)
                auth_user = User(
                    username=username,
                    email=email,
                    first_name=first_name,
                    last_name=last_name,
                    is_active=row.is_active,
                )
                auth_user.set_unusable_password()
                auth_user.save()
            counters["users_created"] += 1
        else:
            if not dry_run:
                changed_fields: list[str] = []
                if auth_user.email != email:
                    auth_user.email = email
                    changed_fields.append("email")
                if auth_user.is_active != row.is_active:
                    auth_user.is_active = row.is_active
                    changed_fields.append("is_active")
                if changed_fields:
                    auth_user.save(update_fields=changed_fields)
                    counters["users_updated"] += 1

        if dry_run:
            return

        assert auth_user is not None
        account, account_created = AccountProfile.objects.get_or_create(
            user=auth_user,
            defaults={"role": row.role, "full_name": row.full_name or auth_user.get_full_name().strip()},
        )
        if account_created:
            counters["account_profiles_created"] += 1
        else:
            account_updates: list[str] = []
            if account.role != row.role:
                account.role = row.role
                account_updates.append("role")
            desired_name = row.full_name or account.full_name
            if desired_name and account.full_name != desired_name:
                account.full_name = desired_name
                account_updates.append("full_name")
            if account_updates:
                account.save(update_fields=account_updates + ["updated_at"])
                counters["account_profiles_updated"] += 1

        if row.role == UserRole.STUDENT:
            target_degrees = [row.target_degree] if row.target_degree else []
            profile, created = StudentProfile.objects.get_or_create(
                account=account,
                defaults={
                    "citizenship": row.citizenship or "",
                    "current_education": row.current_education or "",
                    "target_degrees": target_degrees,
                    "target_country": row.target_country or "",
                },
            )
            if created:
                counters["student_profiles_created"] += 1
            else:
                updates: list[str] = []
                if row.citizenship is not None and profile.citizenship != row.citizenship:
                    profile.citizenship = row.citizenship
                    updates.append("citizenship")
                if row.current_education is not None and profile.current_education != row.current_education:
                    profile.current_education = row.current_education
                    updates.append("current_education")
                if target_degrees and profile.target_degrees != target_degrees:
                    profile.target_degrees = target_degrees
                    updates.append("target_degrees")
                if row.target_country is not None and profile.target_country != row.target_country:
                    profile.target_country = row.target_country
                    updates.append("target_country")
                if updates:
                    profile.save(update_fields=updates)
                    counters["student_profiles_updated"] += 1
        elif row.role == UserRole.RECRUITER:
            if not row.university_name:
                conflicts.append(
                    f"source_user_id={row.source_user_id}: recruiter missing university_name, using placeholder"
                )
            profile, created = RecruiterProfile.objects.get_or_create(
                account=account,
                defaults={
                    "university_name": row.university_name or "Unknown University",
                    "job_title": row.job_title or "",
                    "department": row.department or "",
                    "work_email": row.work_email or "",
                },
            )
            if created:
                counters["recruiter_profiles_created"] += 1
            else:
                updates: list[str] = []
                university_name = row.university_name or profile.university_name
                if profile.university_name != university_name:
                    profile.university_name = university_name
                    updates.append("university_name")
                if row.job_title is not None and profile.job_title != row.job_title:
                    profile.job_title = row.job_title
                    updates.append("job_title")
                if row.department is not None and profile.department != row.department:
                    profile.department = row.department
                    updates.append("department")
                if row.work_email is not None and profile.work_email != row.work_email:
                    profile.work_email = row.work_email
                    updates.append("work_email")
                if updates:
                    profile.save(update_fields=updates)
                    counters["recruiter_profiles_updated"] += 1

        if created_user:
            conflicts.append(
                f"source_user_id={row.source_user_id}: created new auth_user id={auth_user.id} for {email}"
            )

    @staticmethod
    def _clean_optional(value) -> str | None:
        if value is None:
            return None
        cleaned = str(value).strip()
        return cleaned or None

    @staticmethod
    def _split_name(full_name: str) -> tuple[str, str]:
        parts = (full_name or "").strip().split(maxsplit=1)
        if not parts:
            return "", ""
        if len(parts) == 1:
            return parts[0], ""
        return parts[0], parts[1]

    def _build_unique_username(self, email: str) -> str:
        base = email.split("@", 1)[0] or "user"
        username = base
        idx = 1
        while User.objects.filter(username=username).exists():
            idx += 1
            username = f"{base}{idx}"
        return username

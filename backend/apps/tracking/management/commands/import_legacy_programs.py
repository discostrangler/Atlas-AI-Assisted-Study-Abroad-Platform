from __future__ import annotations

from django.core.management.base import BaseCommand
from django.db import connection

from apps.tracking.models import Program


class Command(BaseCommand):
    help = "Import legacy rows from public.programs into tracking_program for the Django app."

    def handle(self, *args, **options):
        with connection.cursor() as cursor:
            cursor.execute(
                """
                select id, name, university, country, major, intake_term
                from public.programs
                order by id
                """
            )
            rows = cursor.fetchall()

        created = 0
        updated = 0

        for legacy_id, name, university, country, major, intake_term in rows:
            program, was_created = Program.objects.get_or_create(
                name=name,
                university=university,
                defaults={
                    "country": country or "",
                    "major": major or "",
                    "intake_term": intake_term or "",
                    "city": "",
                    "degree_level": "Masters",
                    "tuition": 0,
                    "living_cost": 0,
                    "duration": "",
                    "deadline": "",
                    "ranking_band": "",
                    "scholarship": False,
                    "internship": False,
                    "min_gpa": 0,
                    "english_requirement": "",
                    "eligible": True,
                    "is_active": True,
                },
            )

            if was_created:
                created += 1
                continue

            fields_to_update = []
            for field, value in {
                "country": country or "",
                "major": major or "",
                "intake_term": intake_term or "",
            }.items():
                if getattr(program, field) != value:
                    setattr(program, field, value)
                    fields_to_update.append(field)

            if not program.is_active:
                program.is_active = True
                fields_to_update.append("is_active")

            if fields_to_update:
                program.save(update_fields=fields_to_update)
                updated += 1

            self.stdout.write(
                f"synced legacy program {legacy_id}: {name} - {university}"
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Imported legacy programs into tracking_program. created={created}, updated={updated}, total_legacy={len(rows)}"
            )
        )

from __future__ import annotations

from django.core.management.base import BaseCommand

from apps.tracking.models import Program
from apps.tracking.services import create_program


PROGRAM_FIXTURES = [
    {
        "name": "MS Data Science",
        "university": "Stanford University",
        "country": "USA",
        "city": "Stanford",
        "major": "Data Science",
        "degree_level": "Masters",
        "tuition": 58000,
        "living_cost": 24000,
        "duration": "2-0",
        "intake_term": "Fall 2026",
        "deadline": "2026-12-01",
        "ranking_band": "Top 5",
        "scholarship": True,
        "internship": True,
        "min_gpa": 3.5,
        "english_requirement": "TOEFL 100",
    },
    {
        "name": "MSc AI",
        "university": "University of Edinburgh",
        "country": "UK",
        "city": "Edinburgh",
        "major": "Artificial Intelligence",
        "degree_level": "Masters",
        "tuition": 41000,
        "living_cost": 18000,
        "duration": "1-0",
        "intake_term": "Fall 2026",
        "deadline": "2026-11-15",
        "ranking_band": "Top 25",
        "scholarship": True,
        "internship": False,
        "min_gpa": 3.3,
        "english_requirement": "IELTS 7.0",
    },
    {
        "name": "MSc Computer Science",
        "university": "ETH Zurich",
        "country": "Switzerland",
        "city": "Zurich",
        "major": "Computer Science",
        "degree_level": "Masters",
        "tuition": 3000,
        "living_cost": 22000,
        "duration": "2-0",
        "intake_term": "Fall 2026",
        "deadline": "2026-12-15",
        "ranking_band": "Top 10",
        "scholarship": False,
        "internship": True,
        "min_gpa": 3.7,
        "english_requirement": "IELTS 7.0",
    },
    {
        "name": "MSc Data Science",
        "university": "TU Dresden",
        "country": "Germany",
        "city": "Dresden",
        "major": "Data Science",
        "degree_level": "Masters",
        "tuition": 1500,
        "living_cost": 14000,
        "duration": "2-0",
        "intake_term": "Winter 2026",
        "deadline": "2026-10-30",
        "ranking_band": "Top 100",
        "scholarship": False,
        "internship": True,
        "min_gpa": 3.0,
        "english_requirement": "IELTS 6.5",
    },
    {
        "name": "MSc Computer Science",
        "university": "University of Twente",
        "country": "Netherlands",
        "city": "Enschede",
        "major": "Computer Science",
        "degree_level": "Masters",
        "tuition": 19000,
        "living_cost": 15000,
        "duration": "2-0",
        "intake_term": "Fall 2026",
        "deadline": "2026-11-01",
        "ranking_band": "Top 200",
        "scholarship": True,
        "internship": True,
        "min_gpa": 3.1,
        "english_requirement": "IELTS 6.5",
    },
    {
        "name": "MSc Computer Science",
        "university": "University of British Columbia",
        "country": "Canada",
        "city": "Vancouver",
        "major": "Computer Science",
        "degree_level": "Masters",
        "tuition": 29000,
        "living_cost": 20000,
        "duration": "2-0",
        "intake_term": "Fall 2026",
        "deadline": "2026-12-10",
        "ranking_band": "Top 40",
        "scholarship": True,
        "internship": True,
        "min_gpa": 3.4,
        "english_requirement": "TOEFL 90",
    },
]


class Command(BaseCommand):
    help = "Seed idempotent demo programs for the Django app."

    def handle(self, *args, **options):
        created = 0
        updated = 0

        for fixture in PROGRAM_FIXTURES:
            program = Program.objects.filter(
                name=fixture["name"],
                university=fixture["university"],
            ).first()

            if program is None:
                create_program(created_by=None, **fixture)
                created += 1
                continue

            for key, value in fixture.items():
                setattr(program, key, value)
            program.is_active = True
            program.save()
            updated += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded programs: created={created}, updated={updated}, total={Program.objects.count()}"
            )
        )

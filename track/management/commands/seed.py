"""Seed database with demo data. Run once for local dev."""
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from track.models import Application, Document, DocumentVersion, Milestone, Program, Shortlist, Task, User


class Command(BaseCommand):
    help = "Seed database with demo user, programs, shortlist, and sample applications"

    def handle(self, *args, **options):
        user, created = User.objects.update_or_create(
            email="demo@atlas.edu",
            defaults={
                "full_name": "Demo Student",
                "display_name": "Demo Student",
                "role": "student",
            },
        )
        if created:
            self.stdout.write("Created demo user")
        else:
            self.stdout.write("Demo user already exists")

        programs_data = [
            ("MSc Computer Science", "ETH Zurich", "Switzerland", "Computer Science", "Fall 2026"),
            ("MS Data Science", "Stanford University", "USA", "Data Science", "Fall 2026"),
            ("MSc AI", "University of Edinburgh", "UK", "Artificial Intelligence", "Fall 2026"),
        ]
        for name, uni, country, major, intake in programs_data:
            Program.objects.get_or_create(
                name=name, university=uni, defaults={"country": country, "major": major, "intake_term": intake}
            )

        programs = list(Program.objects.all())
        for p in programs:
            Shortlist.objects.get_or_create(user=user, program=p)

        if not Application.objects.filter(user=user).exists():
            base = timezone.now()
            offsets = [14, 28, 42, 56]
            for i, p in enumerate(programs[:2]):
                app = Application.objects.create(user=user, program=p, status="in_progress" if i == 0 else "not_started")
                for idx, (name, order) in enumerate([("Requirements", 0), ("Preparation", 1), ("Submission", 2), ("Decision", 3)]):
                    tasks_map = {
                        "Requirements": ["Gather transcripts", "Request recommendations", "Prepare CV"],
                        "Preparation": ["Draft personal statement", "Tailor documents per program"],
                        "Submission": ["Submit application", "Pay fees", "Send documents"],
                        "Decision": ["Track decision", "Accept/decline offer"],
                    }
                    due = base + timedelta(days=offsets[idx]) if idx < len(offsets) else None
                    m = Milestone.objects.create(application=app, name=name, order=order, due_date=due)
                    for j, tname in enumerate(tasks_map.get(name, [])):
                        Task.objects.create(milestone=m, name=tname, order=j)
            self.stdout.write("Created sample applications with milestones and tasks")

        self.stdout.write(self.style.SUCCESS("Seed complete"))

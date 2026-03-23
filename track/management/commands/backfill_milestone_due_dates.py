"""Backfill due_date for milestones that have none."""
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from track.models import Milestone


class Command(BaseCommand):
    help = "Set due_date for milestones missing it (based on application created_at + offset)"

    def handle(self, *args, **options):
        offsets = [14, 28, 42, 56]
        count = 0
        for m in Milestone.objects.select_related("application").filter(due_date__isnull=True):
            app = m.application
            base = app.created_at or timezone.now()
            idx = m.order if 0 <= m.order < len(offsets) else 0
            m.due_date = base + timedelta(days=offsets[idx])
            m.save()
            count += 1
        self.stdout.write(self.style.SUCCESS(f"Backfilled {count} milestones"))

# Generated manually for recruiter → student decision flow.

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("tracking", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="application",
            name="decision_outcome",
            field=models.CharField(
                blank=True,
                choices=[
                    ("admit", "Admit"),
                    ("waitlist", "Waitlist"),
                    ("reject", "Reject"),
                ],
                max_length=32,
                null=True,
            ),
        ),
    ]

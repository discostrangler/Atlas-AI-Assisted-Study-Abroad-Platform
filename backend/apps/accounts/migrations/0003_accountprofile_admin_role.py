from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0002_remove_studentprofile_target_degree_and_more"),
    ]

    operations = [
        migrations.AlterField(
            model_name="accountprofile",
            name="role",
            field=models.CharField(
                choices=[("student", "Student"), ("recruiter", "Recruiter"), ("admin", "Admin")],
                max_length=32,
            ),
        ),
    ]

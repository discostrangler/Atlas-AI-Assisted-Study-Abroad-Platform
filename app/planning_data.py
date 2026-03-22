from __future__ import annotations

STUDENT_PROFILE = {
    "name": "Avery Chen",
    "target_term": "Fall 2027",
    "budget_usd": 42000,
    "pacing_preference": "balanced",
    "career_goal": "Analytics product role with an internship component",
    "priority_countries": ["Canada", "Netherlands", "Germany"],
}

APPLICATIONS = [
    {
        "id": "ubc-mds",
        "status": "In Progress",
        "program": {
            "university": "University of British Columbia",
            "program_name": "Master of Data Science",
            "country": "Canada",
            "city": "Vancouver",
            "intake_term": "Fall 2027",
        },
        "requirements_source": {
            "label": "UBC admissions checklist",
            "last_checked": "2026-03-22",
        },
        "application_deadline": "2026-05-15",
        "decision_expected": "2026-07-08",
        "requirements": [
            {
                "id": "transcript",
                "label": "Official transcript PDF",
                "category": "Academic",
                "status": "completed",
                "deadline": "2026-04-05",
                "notes": "Registrar-issued transcript for all completed coursework.",
            },
            {
                "id": "cv",
                "label": "One-page CV",
                "category": "Writing",
                "status": "in_progress",
                "deadline": "2026-04-12",
                "notes": "Highlight quantitative projects and internship outcomes.",
            },
            {
                "id": "sop",
                "label": "Statement of purpose",
                "category": "Writing",
                "status": "not_started",
                "deadline": "2026-04-18",
                "notes": "Address research fit, industry goals, and program motivation.",
            },
            {
                "id": "recs",
                "label": "Two recommendation letters",
                "category": "Recommendation",
                "status": "not_started",
                "deadline": "2026-04-01",
                "notes": "Faculty recommenders need at least two weeks of lead time.",
            },
            {
                "id": "language",
                "label": "English proficiency waiver confirmation",
                "category": "Testing",
                "status": "not_started",
                "deadline": "2026-03-29",
                "notes": "Confirm waiver eligibility with prior degree documentation.",
            },
        ],
    },
    {
        "id": "uva-ai",
        "status": "Preparing",
        "program": {
            "university": "University of Amsterdam",
            "program_name": "MSc Artificial Intelligence",
            "country": "Netherlands",
            "city": "Amsterdam",
            "intake_term": "Fall 2027",
        },
        "requirements_source": {
            "label": "UvA graduate admissions page",
            "last_checked": "2026-03-21",
        },
        "application_deadline": "2026-06-02",
        "decision_expected": "2026-07-18",
        "requirements": [
            {
                "id": "eligibility",
                "label": "Course eligibility review",
                "category": "Academic",
                "status": "in_progress",
                "deadline": "2026-04-10",
                "notes": "Confirm math and programming prerequisite coverage.",
            },
            {
                "id": "motivation",
                "label": "Motivation letter",
                "category": "Writing",
                "status": "not_started",
                "deadline": "2026-04-24",
                "notes": "Focus on AI interests, relevant experience, and research fit.",
            },
            {
                "id": "passport",
                "label": "Passport identity page",
                "category": "Application",
                "status": "completed",
                "deadline": "2026-05-04",
                "notes": "Color scan with at least six months of validity remaining.",
            },
            {
                "id": "reference",
                "label": "Academic reference",
                "category": "Recommendation",
                "status": "not_started",
                "deadline": "2026-04-08",
                "notes": "Best requested from an instructor with recent project context.",
            },
        ],
    },
]

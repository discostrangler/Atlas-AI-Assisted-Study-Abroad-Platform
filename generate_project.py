from pathlib import Path

root = Path(".")

files = {
    "login_setup/.gitignore": """__pycache__/
.pytest_cache/
*.pyc
.env
""",

    "login_setup/.env.example": """SECRET_KEY=your_demo_secret_here
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
DATABASE_URL=sqlite:///./login_setup.db
""",

    "login_setup/requirements.txt": """bcrypt==4.1.2
pytest==8.0.2
""",

    "login_setup/README.md": """# Login Setup

This module provides a simple Python-based authentication setup for the group project.

## Features
- Separate student and recruiter login flows
- Recruiter approval required before successful login
- Password hashing using bcrypt
- Role-based access logic
- Demo-friendly and isolated for team integration
""",

    "login_setup/app/__init__.py": """# init
""",

    "login_setup/app/models.py": """class User:
    def __init__(self, username, password_hash, role, approved=True):
        self.username = username
        self.password_hash = password_hash
        self.role = role
        self.approved = approved
""",

    "login_setup/app/utils.py": """import bcrypt

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode(), hashed.encode())
""",

    "login_setup/app/auth.py": """from .models import User
from .utils import hash_password, verify_password

users_db = {}

def register_student(username: str, password: str):
    if username in users_db:
        raise ValueError("User already exists")
    users_db[username] = User(username, hash_password(password), "student", True)
    return "Student registered successfully"

def register_recruiter(username: str, password: str):
    if username in users_db:
        raise ValueError("User already exists")
    users_db[username] = User(username, hash_password(password), "recruiter", False)
    return "Recruiter registered successfully and pending approval"

def approve_recruiter(username: str):
    if username not in users_db or users_db[username].role != "recruiter":
        raise ValueError("Recruiter not found")
    users_db[username].approved = True
    return "Recruiter approved"

def login(username: str, password: str):
    if username not in users_db:
        raise ValueError("User not found")
    user = users_db[username]
    if not verify_password(password, user.password_hash):
        raise ValueError("Invalid password")
    if user.role == "recruiter" and not user.approved:
        raise ValueError("Recruiter account pending approval")
    return f"{user.role.capitalize()} login successful"

def check_role(username: str, expected_role: str) -> bool:
    if username not in users_db:
        return False
    return users_db[username].role == expected_role
""",

    "login_setup/app/main.py": """from .auth import (
    register_student,
    register_recruiter,
    approve_recruiter,
    login,
)

if __name__ == "__main__":
    print(register_student("student1", "password123"))
    print(register_recruiter("recruiter1", "password123"))
    try:
        print(login("recruiter1", "password123"))
    except ValueError as e:
        print("Login blocked:", e)
    print(approve_recruiter("recruiter1"))
    print(login("recruiter1", "password123"))
""",

    "login_setup/tests/test_auth.py": """from login_setup.app.auth import (
    register_student,
    register_recruiter,
    approve_recruiter,
    login,
    users_db,
)

def setup_function():
    users_db.clear()

def test_student_login():
    register_student("alice", "pass123")
    assert login("alice", "pass123") == "Student login successful"

def test_recruiter_needs_approval():
    register_recruiter("bob", "pass123")
    try:
        login("bob", "pass123")
        assert False
    except ValueError as e:
        assert "pending approval" in str(e)

def test_recruiter_login_after_approval():
    register_recruiter("bob", "pass123")
    approve_recruiter("bob")
    assert login("bob", "pass123") == "Recruiter login successful"
""",

    "security_deliverables/README.md": """# Security Deliverables

This folder contains the security contribution for the Intelligent Study Abroad Planning and Tracking Platform group project.
""",

    "security_deliverables/security_features.md": """# Security Features
- Separate login flows for Student and Recruiter
- Recruiter approval before access
- Password hashing using bcrypt
- Role-based access control
- Secure coding approach for academic demo
- Recommended reference: OWASP ASVS
""",

    "security_deliverables/threat_model.md": """# Threat Model
## Key Risks
- Unauthorized access
- Weak password handling
- Privilege escalation
- Unapproved recruiter access
- Sensitive student data exposure

## Mitigations
- Hashed passwords
- Role checks
- Recruiter approval workflow
- Principle of least privilege
""",

    "security_deliverables/risk_assessment.md": """# Risk Assessment
## High
- Unauthorized recruiter access
- Account misuse due to weak password storage

## Medium
- Incorrect role mapping
- Insecure credential handling

## Low
- Missing audit detail in demo environment
""",

    "security_deliverables/compliance_note.md": """# Compliance Note
For this academic project, the recommended security reference framework is OWASP ASVS.

Why OWASP ASVS:
- Recognized application security verification standard
- Easy to cite in software engineering reports
- Fits login, access control, and credential protection discussions
""",

    "security_deliverables/report_paragraph.md": """# Report Paragraph
The security module for the Intelligent Study Abroad Planning and Tracking Platform focuses on authentication and access control for Student and Recruiter roles. The design separates login logic by role, requires recruiter approval before successful access, applies password hashing for secure credential storage, and uses role-based checks to reduce unauthorized access risk. For academic alignment and secure design justification, the module references OWASP ASVS as the recommended application security framework.
""",

    "security_deliverables/viva_explanation.md": """# Viva Explanation
If asked in viva:
- I handled authentication and security deliverables
- I separated Student and Recruiter login logic
- Recruiters require approval before access
- Passwords are hashed using bcrypt
- Role-based access control is included
- I used OWASP ASVS as the recommended framework for secure design justification
""",
}

for path_str, content in files.items():
    path = root / path_str
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")

print("Project files created successfully.")
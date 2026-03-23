from .models import User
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

from login_setup.app.auth import (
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

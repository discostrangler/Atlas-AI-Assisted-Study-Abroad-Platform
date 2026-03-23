from .auth import (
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

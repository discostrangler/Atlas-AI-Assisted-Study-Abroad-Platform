class User:
    def __init__(self, username, password_hash, role, approved=True):
        self.username = username
        self.password_hash = password_hash
        self.role = role
        self.approved = approved

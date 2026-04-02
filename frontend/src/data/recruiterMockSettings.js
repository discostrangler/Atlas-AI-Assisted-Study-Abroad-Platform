/** Mock team and notification defaults for recruiter settings (until API). */

export const RECRUITER_MOCK_TEAM = [
  {
    id: "u1",
    name: "Prof. Anna Chen",
    email: "achen@school.engineering.edu",
    role: "admin",
    lastActive: "2026-04-02",
  },
  {
    id: "u2",
    name: "James Park",
    email: "jpark@school.engineering.edu",
    role: "reviewer",
    lastActive: "2026-04-01",
  },
  {
    id: "u3",
    name: "Mira Singh",
    email: "msingh@school.engineering.edu",
    role: "reviewer",
    lastActive: "2026-03-30",
  },
  {
    id: "u4",
    name: "Read-only analytics",
    email: "analytics@school.engineering.edu",
    role: "read_only",
    lastActive: "2026-03-15",
  },
];

export const ROLE_LABELS = {
  admin: "Admin",
  reviewer: "Reviewer",
  read_only: "Read-only",
};

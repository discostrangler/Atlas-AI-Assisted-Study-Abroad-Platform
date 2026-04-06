/** Mock dashboard data for recruiter overview (until API). */

export const RECRUITER_DASHBOARD_STATS = [
  { id: "live", label: "Open listings", value: "3", hint: "Programs accepting applications" },
  { id: "apps", label: "Applications (cycle)", value: "847", hint: "Across all open programs" },
  { id: "review", label: "In review", value: "126", hint: "Awaiting reader or committee" },
  { id: "soon", label: "Deadlines ≤14 days", value: "2", hint: "Rounds closing soon" },
];

export const RECRUITER_DASHBOARD_TASKS = [
  {
    id: "t1",
    title: "Assign primary readers — CS Ph.D. Round 1",
    meta: "42 applications pending",
    due: "Today",
    urgent: true,
  },
  {
    id: "t2",
    title: "Publish EE M.S. deadline extension notice",
    meta: "Policy & comms",
    due: "Tomorrow",
    urgent: false,
  },
  {
    id: "t3",
    title: "Review waiver requests (batch)",
    meta: "8 pending",
    due: "Apr 5",
    urgent: false,
  },
];

export const RECRUITER_DASHBOARD_ACTIVITY = [
  {
    id: "a1",
    text: "48 new applications submitted across live programs",
    time: "2 hours ago",
    type: "applications",
  },
  {
    id: "a2",
    text: "LOR package completed for applicant #4821 (CS Ph.D.)",
    time: "Yesterday",
    type: "lor",
  },
  {
    id: "a3",
    text: "Listing “M.S. Statistics” deadline is in 12 days",
    time: "Yesterday",
    type: "deadline",
  },
  {
    id: "a4",
    text: "Reviewer J. Park commented on 3 files in EE M.S.",
    time: "Apr 1",
    type: "review",
  },
];

/** Upcoming deadline milestones (sorted by date). */
export const RECRUITER_DASHBOARD_DEADLINES = [
  {
    id: "d1",
    dateLabel: "Apr 14, 2026",
    daysUntil: 12,
    title: "M.S. Statistics — Round 1 closes",
    programId: "stats-ms-2026",
  },
  {
    id: "d2",
    dateLabel: "Sep 1, 2026",
    daysUntil: 152,
    title: "Portal opens — Fall 2027 cohort (draft)",
    programId: null,
  },
  {
    id: "d3",
    dateLabel: "Dec 1, 2026",
    daysUntil: 243,
    title: "Ph.D. CS — Early consideration",
    programId: "cs-phd-2026",
  },
  {
    id: "d4",
    dateLabel: "Jan 15, 2027",
    daysUntil: 288,
    title: "M.S. EE — Regular decision",
    programId: "ee-ms-2026",
  },
];

export const RECRUITER_DASHBOARD_NOTIFICATIONS = [
  {
    id: "n1",
    title: "Letters of recommendation",
    body: "Applicant #5910 — 2 of 3 LORs received; 1 pending.",
    time: "2h ago",
    unread: true,
  },
  {
    id: "n2",
    title: "System",
    body: "Weekly export of application PDFs is ready for download.",
    time: "Yesterday",
    unread: false,
  },
  {
    id: "n3",
    title: "Committee message",
    body: "Reminder: first read deadline for CS Ph.D. Round 1 is Apr 18.",
    time: "Apr 1",
    unread: false,
  },
];

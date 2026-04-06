/**
 * Central definitions for recruiter application actions (labels + ids).
 * Handlers stay in page components; map action ids in switch/callbacks.
 */

/** Single line for demo alerts until APIs exist (keep copy in sync everywhere). */
export const RECRUITER_DEMO_ALERT_SUFFIX = "not connected to the backend (demo)";

/** Single-applicant detail: final decision buttons (demo alerts). */
export const RECRUITER_APPLICANT_DECISION_ACTIONS = [
  { id: "admit", label: "Admit", buttonClassName: "button" },
  { id: "waitlist", label: "Waitlist", buttonClassName: "button button-secondary" },
  { id: "reject", label: "Reject", buttonClassName: "button button-secondary" },
];

/** Inbox toolbar (always visible). */
export const RECRUITER_INBOX_TOP_ACTIONS = [
  { id: "export_csv", label: "Export CSV", buttonClassName: "button button-secondary" },
  {
    id: "email_selected",
    label: "Email selected",
    buttonClassName: "button button-secondary",
    disabledWhenNoSelection: true,
  },
  { id: "assign_reviewers", label: "Assign reviewers", buttonClassName: "button" },
];

/** Inbox bulk bar (when ≥1 row selected). */
export const RECRUITER_INBOX_BULK_ACTIONS = [
  { id: "move_stage", label: "Move stage", buttonClassName: "button button-secondary" },
  { id: "assign_reviewers", label: "Assign reviewers", buttonClassName: "button button-secondary" },
  { id: "send_email", label: "Send email", buttonClassName: "button button-secondary" },
  { id: "export", label: "Export", buttonClassName: "button button-secondary" },
  { id: "clear_selection", label: "Clear selection", variant: "link" },
];

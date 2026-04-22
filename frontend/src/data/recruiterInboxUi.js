/**
 * Recruiter inbox UI constants (labels, sort / status options).
 *
 * Every applicant row on the inbox comes from Supabase via
 * `GET /api/recruiter/applications`; this module keeps the constant tables
 * that describe how to *render* backend rows — they are just vocabulary,
 * not data.
 */

export const INBOX_LISTING_TITLE = "All programs";
export const INBOX_METRICS_DEADLINE_HINT = "April 15 response window for offers";
export const INBOX_DEADLINE_COUNTDOWN = "29";

export const INBOX_STATUS_LABELS = {
  submitted: "New",
  under_review: "Under review",
  offer: "Offer sent",
  waitlist: "Waitlist",
  reject: "Rejected",
};

/** Status filter row (matches `status` on each row). */
export const INBOX_STATUS_ROW_FILTERS = [
  { id: "all", label: "All" },
  { id: "submitted", label: "New" },
  { id: "under_review", label: "Under review" },
  { id: "offer", label: "Offer sent" },
  { id: "waitlist", label: "Waitlist" },
  { id: "reject", label: "Rejected" },
];

/** Kanban (legacy reference, no longer used by the inbox table view). */
export const KANBAN_COLUMNS = [
  { statusKey: "submitted", title: "New", subtitle: "Not yet reviewed" },
  { statusKey: "under_review", title: "Under review", subtitle: "Assigned reviewers" },
  { statusKey: "offer", title: "Offer sent", subtitle: "Track replies" },
  { statusKey: "waitlist", title: "Waitlist", subtitle: "Ordered queue" },
  { statusKey: "reject", title: "Rejected", subtitle: "Decisions final" },
];

export const INBOX_SORT_OPTIONS = [
  { id: "submitted_desc", label: "Submission date" },
  { id: "score_desc", label: "Rubric score" },
  { id: "name_asc", label: "Name A–Z" },
];

export const DEGREE_BADGE_LABELS = {
  ug: "UG",
  mba: "MBA",
  msc: "MSc",
  phd: "PhD",
};

/**
 * @typedef {Object} InboxApplication — shape of rows returned from the
 * recruiter applications API. The backend serializer
 * (`backend/apps/accounts/recruiter_applications_list.py`) mirrors this.
 *
 * @property {string} id
 * @property {number} [backendApplicationId]
 * @property {string} name
 * @property {string} program
 * @property {'ug'|'mba'|'msc'|'phd'} degree
 * @property {string|null} roundKey
 * @property {string|null} roundLabel
 * @property {string|null} roundBadgeVariant
 * @property {'early'|'regular'|'final'|null} roundGroupForAll
 * @property {'submitted'|'under_review'|'offer'|'waitlist'|'reject'} status
 * @property {number} completenessPct
 * @property {string} country
 * @property {string} priorSchool
 * @property {string} gpa
 * @property {'intl'|'domestic'} residency
 * @property {number|null} rubricScore
 * @property {string} submittedAt
 * @property {number} lorReceived
 * @property {number} lorRequired
 * @property {{id:number, full_name:string, email:string}|null} [reviewer]
 * @property {string|null} reviewerLine
 * @property {string|null} offerLine
 * @property {number|null} waitlistRank
 * @property {string} email
 */

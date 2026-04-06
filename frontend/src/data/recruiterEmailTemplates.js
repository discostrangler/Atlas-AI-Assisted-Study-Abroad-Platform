/**
 * Recruiter-facing email copy for mailto / future API sends (English only).
 * Placeholders use [Brackets]; see `buildEmailTemplateVars` in recruiterEmailTemplateFill.js.
 */

/** Select this to use the short default mailto (no template body). */
export const RECRUITER_EMAIL_TEMPLATE_NONE = "none";

export const RECRUITER_EMAIL_TEMPLATES = [
  {
    id: "application_received",
    label: "Application received (confirmation)",
    subject: "Application Received — [Program Name] at [Organization]",
    body: `Dear [Applicant Name],

Thank you for submitting your application to the [Bachelor's / Master's / PhD] program in [Field] at [Organization]. We are pleased to confirm that your application has been received and is currently under review by our admissions committee.

You can expect to hear from us by [Date]. In the meantime, no further action is required.

Should you have any questions, please don't hesitate to reach out.

Best regards,
[Recruiter Name]
[Title] — [Organization]`,
  },
  {
    id: "interview_invitation",
    label: "Interview invitation",
    subject: "Interview Invitation — [Program Name] at [Organization]",
    body: `Dear [Applicant Name],

Congratulations! After a careful review of your application, we are pleased to invite you to interview for the [Bachelor's / Master's / PhD] program in [Field] at [Organization].

Interview details:
📅 Date & Time: [Date and Time]
📍 Format: [In-person / Online via Zoom/Teams]
⏱ Duration: approximately [30–45] minutes

Please confirm your availability by replying to this email no later than [Confirmation Deadline].

We look forward to speaking with you.

Best regards,
[Recruiter Name]
[Title] — [Organization]`,
  },
  {
    id: "offer",
    label: "Offer of admission",
    subject: "Offer of Admission — [Program Name] at [Organization]",
    body: `Dear [Applicant Name],

It is with great pleasure that we offer you admission to the [Bachelor's / Master's / PhD] program in [Field] at [Organization], commencing [Start Term, e.g. Fall 2026].

Your application stood out for the strength of your academic record, your research experience, and your personal statement. We are confident you will be a valuable addition to our community.

To accept this offer, please complete the enrollment form at [Link] by [Acceptance Deadline].

A formal offer letter with full details — including tuition, funding (if applicable), and orientation information — will be sent to you separately.

Congratulations, and welcome!

Sincerely,
[Recruiter Name]
[Title] — [Organization]`,
  },
  {
    id: "rejection",
    label: "Rejection",
    subject: "Update on Your Application — [Program Name] at [Organization]",
    body: `Dear [Applicant Name],

Thank you for the time and effort you invested in applying to the [Bachelor's / Master's / PhD] program in [Field] at [Organization].

After careful deliberation, our admissions committee has determined that we are unable to offer you a place in the program at this time. This was an exceptionally competitive cycle, and this decision does not diminish the quality of your application or your potential.

We sincerely wish you success in your academic and professional journey, and encourage you to continue pursuing your goals.

Thank you again for your interest in [Organization].

Kind regards,
[Recruiter Name]
[Title] — [Organization]`,
  },
  {
    id: "waitlist",
    label: "Waitlist",
    subject: "Waitlist Notification — [Program Name] at [Organization]",
    body: `Dear [Applicant Name],

Thank you for applying to the [Bachelor's / Master's / PhD] program in [Field] at [Organization]. After a thorough review of your application, we have placed you on our waitlist for the [Year] intake.

Being waitlisted reflects the highly competitive nature of our admissions process — your application demonstrated genuine strengths, and you remain under active consideration should a place become available.

We expect to provide a final update by [Date]. In the meantime, if you have any new achievements, awards, or publications to add to your file, you are welcome to send them to us.

Thank you for your patience, and we appreciate your continued interest in [Organization].

Best regards,
[Recruiter Name]
[Title] — [Organization]`,
  },
  {
    id: "deferral",
    label: "Deferral",
    subject: "Application Deferral — [Program Name] at [Organization]",
    body: `Dear [Applicant Name],

Thank you for your application to the [Bachelor's / Master's / PhD] program in [Field] at [Organization].

After reviewing your application, the admissions committee has decided to defer your application to the [Next Term, e.g. Spring 2027] intake. This decision allows us additional time to consider your candidacy in a future cycle.

No new application is required. Your existing materials will be carried forward automatically. We will be in touch by [Date] with a final decision.

Thank you for your understanding.

Best regards,
[Recruiter Name]
[Title] — [Organization]`,
  },
];

/** Quick reference for product docs / tooltips */
export const RECRUITER_EMAIL_PLACEHOLDER_REFERENCE = [
  { key: "Applicant Name", desc: "Applicant full name (bulk mail uses “applicant”)" },
  { key: "Program Name", desc: "e.g. PhD Computer Science" },
  { key: "Field", desc: "e.g. Computer Science" },
  { key: "Organization", desc: "University or unit name" },
  { key: "Bachelor's / Master's / PhD", desc: "Degree level label" },
  { key: "Recruiter Name", desc: "Sender name" },
  { key: "Title", desc: "Sender title" },
  { key: "Date", desc: "Deadline or follow-up date" },
  { key: "Link", desc: "Portal URL" },
];

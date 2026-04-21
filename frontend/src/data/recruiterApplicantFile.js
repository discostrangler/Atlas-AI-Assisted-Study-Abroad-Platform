import { INBOX_STATUS_LABELS } from "./recruiterInboxUi";

/**
 * Applicant-file shape consumed by RecruiterApplicantDetailPage.
 *
 * Every field now comes from the backend:
 *   - `applicant`, `program`, `status`, `internal_notes`, `reviewer`
 *     from `/api/recruiter/applications/<id>` (recruiter_application_update.py)
 *   - the rich form sections (GPA, tests, LORs, documents, program Q&A,
 *     rubric criteria) from `Application.applicant_snapshot` JSON that the
 *     student side populates when submitting.
 *
 * Sections that don't exist on the snapshot yet render a placeholder "—"
 * instead of a mock value.
 */

const DEFAULT_RUBRIC_CRITERIA = [
  { key: "research", label: "Research excellence & publications", weightPct: 30 },
  { key: "sop", label: "Statement of purpose", weightPct: 20 },
  { key: "academic", label: "Academic record (GPA + transcripts)", weightPct: 20 },
  { key: "lor", label: "Letters of recommendation", weightPct: 15 },
  { key: "tests", label: "Test scores (GRE / English)", weightPct: 15 },
];

function inboxStatusFromDetail(detail) {
  const outcome = (detail.decision_outcome || "").toLowerCase();
  if (detail.status === "decision") {
    if (outcome === "admit") return "offer";
    if (outcome === "waitlist") return "waitlist";
    if (outcome === "reject") return "reject";
    return "under_review";
  }
  if (detail.status === "under_review") return "under_review";
  return "submitted";
}

function degreeBucket(level) {
  const s = (level || "").toLowerCase();
  if (s.includes("phd") || s.includes("doctor")) return "phd";
  if (s.includes("mba")) return "mba";
  if (s.includes("bach")) return "ug";
  return "msc";
}

/**
 * Build the page model from a backend detail payload + its `applicant_snapshot`.
 *
 * @param {object} detail — response of /api/recruiter/applications/<id>
 */
export function buildApplicantFileFromBackend(detail) {
  const applicant = detail.applicant || {};
  const program = detail.program || {};
  const snap = detail.applicant_snapshot || {};
  const inboxStatus = inboxStatusFromDetail(detail);

  const row = {
    id: `app-${detail.id}`,
    backendApplicationId: detail.id,
    name: applicant.full_name || "Unknown applicant",
    program: program.name || "(program unknown)",
    degree: degreeBucket(program.degree_level),
    roundKey: snap.roundKey ?? null,
    roundLabel: snap.roundLabel ?? null,
    roundBadgeVariant: snap.roundBadgeVariant ?? null,
    roundGroupForAll: snap.roundGroupForAll ?? null,
    status: inboxStatus,
    completenessPct:
      typeof snap.completenessPct === "number" ? snap.completenessPct : 100,
    country: snap.country ?? "",
    priorSchool: snap.priorSchool ?? "",
    gpa: snap.gpa ?? "",
    residency: snap.residency ?? "intl",
    rubricScore: typeof snap.rubricScore === "number" ? snap.rubricScore : null,
    submittedAt: (detail.created_at || "").slice(0, 10),
    lorReceived: Number.isFinite(Number(snap.lorReceived))
      ? Number(snap.lorReceived)
      : 0,
    lorRequired: Number.isFinite(Number(snap.lorRequired))
      ? Number(snap.lorRequired)
      : 0,
    reviewerLine: snap.reviewerLine ?? null,
    offerLine: snap.offerLine ?? null,
    waitlistRank: snap.waitlistRank ?? null,
    email: applicant.email || "",
  };

  const documents = Array.isArray(snap.documents)
    ? snap.documents.map((d, i) => ({
        id: d.id || `doc-${i}`,
        label: d.label || "Document",
        required: Boolean(d.required),
        status: d.status === "uploaded" ? "uploaded" : "missing",
      }))
    : [];

  const lors = Array.isArray(snap.lors)
    ? snap.lors.map((lor, i) => ({
        id: lor.id || `lor-${i}`,
        name: lor.name || "(unnamed)",
        affiliation: lor.affiliation || "",
        status: lor.status === "received" ? "received" : "pending",
        submittedAt: lor.submittedAt || null,
      }))
    : [];

  const questions = Array.isArray(snap.questions)
    ? snap.questions.map((q, i) => ({
        key: q.key || `q-${i}`,
        label: q.label || "Question",
        type: q.type || "Short answer",
        required: Boolean(q.required),
        answer: q.answer || "—",
      }))
    : [];

  const rubricRows = Array.isArray(snap.rubricCriteria) && snap.rubricCriteria.length > 0
    ? snap.rubricCriteria.map((c) => ({
        key: c.key,
        label: c.label || c.key,
        weightPct: Number.isFinite(Number(c.weightPct)) ? Number(c.weightPct) : 0,
        score: typeof c.score === "number" ? c.score : null,
      }))
    : DEFAULT_RUBRIC_CRITERIA.map((c) => ({ ...c, score: null }));

  return {
    summary: row,
    statusLabel: INBOX_STATUS_LABELS[inboxStatus] ?? inboxStatus,
    email: applicant.email || "",
    citizenship: snap.citizenship || row.country || "—",
    priorDegree: snap.priorDegree || "—",
    undergradGpa: snap.undergradGpa || "—",
    classRank: snap.classRank || "—",
    gre:
      snap.gre && typeof snap.gre === "object"
        ? {
            verbal: snap.gre.verbal ?? "—",
            quant: snap.gre.quant ?? "—",
            writing: snap.gre.writing ?? "—",
          }
        : { verbal: "—", quant: "—", writing: "—" },
    greNote: snap.greNote || "GRE scores are captured on the student's application profile.",
    toefl: snap.toefl ?? "—",
    ielts: snap.ielts ?? null,
    documents,
    lors,
    questions,
    rubricRows,
    rubricTotal:
      typeof snap.rubricScore === "number" ? snap.rubricScore : null,
    internalNotesPlaceholder: "Internal committee notes (not visible to applicant)…",
    assignedReaders: Array.isArray(snap.assignedReaders) ? snap.assignedReaders : [],
  };
}

import { INBOX_STATUS_LABELS, RECRUITER_MOCK_INBOX } from "./recruiterMockInbox";

const RUBRIC_CRITERIA = [
  { key: "research", label: "Research excellence & publications", weightPct: 30 },
  { key: "sop", label: "Statement of purpose", weightPct: 20 },
  { key: "academic", label: "Academic record (GPA + transcripts)", weightPct: 20 },
  { key: "lor", label: "Letters of recommendation", weightPct: 15 },
  { key: "tests", label: "Test scores (GRE / English)", weightPct: 15 },
];

const DOC_TYPES = [
  { id: "sop", label: "Statement of purpose", required: true },
  { id: "cv", label: "CV / Resume", required: true },
  { id: "transcript", label: "Unofficial transcripts", required: true },
  { id: "ws", label: "Writing sample", required: false },
];

const BASE_QUESTIONS = [
  {
    key: "research_exp",
    label: "Research experience",
    type: "Long answer",
    required: true,
  },
  {
    key: "faculty",
    label: "Faculty interest (up to 3)",
    type: "Structured",
    required: true,
  },
  {
    key: "integrity",
    label: "Academic integrity disclosure",
    type: "Required attestation",
    required: true,
  },
  {
    key: "fellowships",
    label: "External fellowships (e.g. NSF GRFP, Knight-Hennessy)",
    type: "Short answer",
    required: false,
  },
];

const ANSWERS_BY_APP = {
  "app-4821": {
    research_exp:
      "Two years on graph neural networks for protein interface prediction; first-author workshop paper; REU at partner lab.",
    faculty: "Prof. A. Chen (theory), Prof. M. Iyer (ML systems), Prof. S. Okonkwo (NLP).",
    integrity: "No — I have not been subject to academic probation, suspension, or related disciplinary action.",
    fellowships: "Applying to NSF GRFP (declared on portal).",
  },
  "app-5102": {
    research_exp:
      "Signal processing internship; senior thesis on edge deployment of tiny models for power systems.",
    faculty: "Prof. R. Diaz (circuits), Prof. L. Hsu (robotics).",
    integrity: "No.",
    fellowships: "—",
  },
};

const DEFAULT_ANSWERS = {
  research_exp:
    "Graduate coursework and project experience aligned with the program; details available in CV and SOP.",
  faculty: "See Statement of Purpose for faculty alignment.",
  integrity: "No — I have not been subject to academic probation, suspension, or related disciplinary action.",
  fellowships: "Not applying to external fellowships at this time.",
};

const RECOMMENDERS = [
  { id: "r1", name: "Prof. Lin Zhao", affiliation: "Tsinghua University, Computer Science" },
  { id: "r2", name: "Dr. Samir Patel", affiliation: "Industry research (prior internship supervisor)" },
  { id: "r3", name: "Prof. Nina Kowalski", affiliation: "ETH Zürich, visiting advisor" },
];

function distributeRubric(total, hasScore) {
  if (!hasScore || total == null) {
    return RUBRIC_CRITERIA.map((c) => ({ ...c, score: null }));
  }
  const base = total / 10;
  const jitter = [0.04, -0.02, 0.03, -0.04, 0.02];
  return RUBRIC_CRITERIA.map((c, i) => {
    const raw = Math.min(10, Math.max(0, base * 10 + (jitter[i] || 0) * 10));
    return { ...c, score: Math.round(raw * 10) / 10 };
  });
}

const LOR_DATES = ["2026-03-26", "2026-03-27", "2026-03-29"];

function buildLors(row) {
  return RECOMMENDERS.map((rec, idx) => {
    const n = idx + 1;
    const received = n <= row.lorReceived;
    return {
      ...rec,
      status: received ? "received" : "pending",
      submittedAt: received ? LOR_DATES[idx] : null,
    };
  });
}

function buildDocuments(row) {
  const missingTranscript = row.completenessPct < 95;
  return DOC_TYPES.map((d) => ({
    ...d,
    status: d.id === "transcript" && missingTranscript ? "missing" : "uploaded",
  }));
}

function buildFile(row) {
  const answers = { ...DEFAULT_ANSWERS, ...(ANSWERS_BY_APP[row.id] || {}) };
  const rubricRows = distributeRubric(row.rubricScore, row.rubricScore != null);

  return {
    summary: row,
    statusLabel: INBOX_STATUS_LABELS[row.status],
    email: `${row.id.replace("app-", "applicant")}@file.mail.atlas.test`,
    citizenship: row.country,
    priorDegree: row.program.includes("Ph.D.") ? "B.S. with honors (related field)" : "B.S. (related field)",
    undergradGpa: row.completenessPct >= 95 ? "3.75 / 4.0" : "3.62 / 4.0 (in progress)",
    classRank: "Top 5% of department (self-reported)",
    gre: { verbal: 160, quant: 168, writing: 4.0 },
    greNote: "GRE optional — scores submitted",
    toefl: 108,
    ielts: null,
    documents: buildDocuments(row),
    lors: buildLors(row),
    questions: BASE_QUESTIONS.map((q) => ({
      ...q,
      answer: answers[q.key] || DEFAULT_ANSWERS[q.key] || "—",
    })),
    rubricRows,
    rubricTotal: row.rubricScore,
    internalNotesPlaceholder: "Internal committee notes (not visible to applicant)…",
    assignedReaders: ["J. Park (primary)", "M. Singh"],
  };
}

/**
 * @param {string} applicationId
 * @returns {ReturnType<typeof buildFile> | null}
 */
export function getApplicantFile(applicationId) {
  const aliases = { "sample-001": "app-4821" };
  const id = aliases[applicationId] || applicationId;
  const row = RECRUITER_MOCK_INBOX.find((r) => r.id === id);
  if (!row) return null;
  return buildFile(row);
}

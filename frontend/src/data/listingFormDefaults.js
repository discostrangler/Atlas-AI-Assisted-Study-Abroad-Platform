import { loadSavedListingById } from "../utils/listingStorage";
import { RECRUITER_MOCK_LISTINGS } from "./recruiterMockListings";

export function emptyListingForm() {
  return {
    programTitle: "",
    degreeLevel: "",
    entryTerm: "",
    listingStatus: "draft",
    programDescription: "",
    researchTags: "",
    websiteUrl: "",
    priorDegree: "",
    acceptableMajors: "",
    minGpa: "",
    greGeneral: "",
    greSubject: "",
    toeflMin: "",
    ieltsMin: "",
    englishExemption: "",
    deadlinesText: "",
    documentsSectionText: "",
    questionsSectionText: "",
    rubricResearch: 30,
    rubricSop: 20,
    rubricAcademic: 20,
    rubricLor: 15,
    rubricTests: 15,
    feeAmount: "",
    feeWaiver: "",
    funding: "",
    stipend: "",
    visibilityLabel: "",
    contactEmail: "",
    dgsName: "",
    coordinatorNote: "",
    keyDatesText: "",
    complianceIntro: "",
  };
}

const CS_PHD_FALL_2026_FILLED = {
  programTitle: "Ph.D. in Computer Science",
  degreeLevel: "Ph.D.",
  entryTerm: "Fall 2026",
  listingStatus: "live",
  programDescription:
    "Doctoral training emphasizing rigorous foundations and research leadership. Students join faculty-led groups across AI/ML, systems, theory, and interdisciplinary areas. Funding typically includes RA/TA support subject to satisfactory progress.",
  researchTags: "Artificial Intelligence, Machine Learning, NLP, Systems, Computer Vision, Theory",
  websiteUrl: "https://www.example.edu/cs/phd",
  priorDegree: "Bachelor's or Master's",
  acceptableMajors: "CS, EE, Mathematics, Statistics, or closely related",
  minGpa: "3.5",
  greGeneral: "Optional — department does not require for 2026",
  greSubject: "Not required",
  toeflMin: "100",
  ieltsMin: "7.5",
  englishExemption:
    "Exemption may apply for applicants who have completed a full-time bachelor’s or higher degree at a U.S. institution or in certain English-medium programs; see graduate admissions policy.",
  deadlinesText:
    "Round 1 — Early consideration: December 1, 2025\nRound 2 — Regular decision: January 15, 2026\nFinal / hard deadline: March 1, 2026",
  documentsSectionText: `Required documents (summary)
• Statement of purpose — required; 1–2 pages; research fit and faculty alignment.
• CV / résumé — required.
• Unofficial transcripts — required for all post-secondary institutions. Official transcripts only after admission.
• Letters of recommendation — exactly 3; submitted only by recommenders in the portal.
• Writing sample — optional unless a track specifies one.
• Diversity statement — optional.`,
  questionsSectionText: `Program-specific questions
• Research experience — long answer, required.
• Faculty interest — list up to 3 faculty, required.
• Faculty contact — optional yes/no + text.
• Publications / posters — optional.
• External fellowships — NSF GRFP, Knight-Hennessy, etc.
• Academic integrity disclosure — required attestation.`,
  rubricResearch: 30,
  rubricSop: 20,
  rubricAcademic: 20,
  rubricLor: 15,
  rubricTests: 15,
  feeAmount: "$105",
  feeWaiver: "Yes — need-based (per policy)",
  funding: "Full (RA/TA typical)",
  stipend: "$42,000 / yr",
  visibilityLabel: "Public catalog",
  contactEmail: "grad-admissions@example.edu",
  dgsName: "Prof. A. Chen",
  coordinatorNote: "See department directory",
  keyDatesText:
    "Portal opens: Sept 1, 2025\nHard deadline: Mar 1, 2026\nDecisions (typical): Mar–Apr 2026\nReply deadline (US): Apr 15, 2026",
  complianceIntro:
    "Include nondiscrimination, April 15 Resolution, one application per cycle, and privacy links per your institution.",
};

/**
 * @param {string} listingId route param; "new" = blank form
 */
export function getInitialListingForm(listingId) {
  const base = emptyListingForm();
  if (!listingId || listingId === "new") {
    return base;
  }
  const saved = loadSavedListingById(listingId);
  if (saved?.form && typeof saved.form === "object") {
    return { ...base, ...saved.form };
  }
  if (listingId === "cs-phd-2026") {
    return { ...base, ...CS_PHD_FALL_2026_FILLED };
  }
  const row = RECRUITER_MOCK_LISTINGS.find((r) => r.id === listingId);
  if (!row) {
    return base;
  }
  return {
    ...base,
    programTitle: row.programName,
    degreeLevel: row.degree,
    entryTerm: row.intakeTerm,
    listingStatus: row.status,
    visibilityLabel: row.visibility === "public" ? "Public catalog" : "Invite-only",
  };
}

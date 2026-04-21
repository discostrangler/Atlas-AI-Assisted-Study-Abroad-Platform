/**
 * Map the recruiter listing form (client shape) → backend `tracking.Program` payload.
 *
 * Backend expects (see `backend/apps/tracking/views.py::_normalize_program_payload`):
 *   name, university, country, city, major, ranking_band, english_requirement,
 *   degree_level ∈ {Bachelor's, Master's, Doctorate (PhD), Postdoctoral, Other},
 *   tuition, living_cost, duration_years, duration_months,
 *   intake_season ∈ {Fall, Winter, Spring, Summer}, intake_year,
 *   deadline (ISO YYYY-MM-DD or ""), min_gpa, scholarship, internship,
 *   eligible, is_active
 *
 * The listing form UI does not collect every field, so we fall back to sensible
 * defaults (0 / "" / true) so creates succeed. Required-field validation only
 * fails for things with no safe default (title, degree level, entry term).
 */

export const DEGREE_LEVEL_OPTIONS = [
  "Bachelor's",
  "Master's",
  "Doctorate (PhD)",
  "Postdoctoral",
  "Other",
];

export const INTAKE_SEASONS = ["Fall", "Winter", "Spring", "Summer"];

/** Map a free-text degree label to the backend enum. Returns null if unmappable. */
export function normalizeDegreeLevel(raw) {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return null;
  if (s.startsWith("ph") || s.includes("doctor") || s.includes("phd")) return "Doctorate (PhD)";
  if (s.startsWith("post")) return "Postdoctoral";
  if (s.startsWith("bach") || s === "bs" || s === "ba" || s === "b.s." || s === "b.a.") return "Bachelor's";
  if (
    s.startsWith("mast") ||
    s === "ms" ||
    s === "ma" ||
    s === "msc" ||
    s === "m.s." ||
    s === "m.a." ||
    s === "m.sc."
  ) return "Master's";
  if (DEGREE_LEVEL_OPTIONS.includes(raw)) return raw;
  return "Other";
}

/** Parse "Fall 2026" → { season: "Fall", year: 2026 }. Returns null if invalid. */
export function parseEntryTerm(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const m = s.match(/^(Fall|Winter|Spring|Summer)\s+(\d{4})$/i);
  if (!m) return null;
  const season = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
  const year = Number(m[2]);
  if (!INTAKE_SEASONS.includes(season)) return null;
  if (!Number.isFinite(year) || year < 2000 || year > 2100) return null;
  return { season, year };
}

function coerceNumber(raw, fallback) {
  if (raw == null || raw === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

/** ISO date YYYY-MM-DD (backend also accepts this exact format). */
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validateDeadline(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return { ok: true, value: "" };
  if (!ISO_DATE_RE.test(s)) return { ok: false };
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return { ok: false };
  return { ok: true, value: s };
}

/**
 * Build the POST/PATCH payload. Throws `Error` with `.fields` listing missing or invalid fields.
 *
 * @param {object} form listing form (see `data/listingFormDefaults.js`)
 * @param {object} currentUser atlas `/api/auth/me` payload (for university)
 * @param {{ partial?: boolean }} [opts]
 * @returns {object} JSON-serializable body
 */
export function buildProgramPayload(form, currentUser, { partial = false } = {}) {
  const fields = [];

  const name = String(form.programTitle ?? "").trim();
  if (!partial && !name) fields.push("programTitle");

  const university = String(currentUser?.profile?.university_name ?? "").trim();
  if (!partial && !university) fields.push("university_name (profile)");

  const degree_level = normalizeDegreeLevel(form.degreeLevel);
  if (!partial && !degree_level) fields.push("degreeLevel");

  const intake = parseEntryTerm(form.entryTerm);
  if (!partial && !intake) fields.push('entryTerm ("Fall YYYY")');

  const deadlineResult = validateDeadline(form.deadline);
  if (!deadlineResult.ok) fields.push('deadline ("YYYY-MM-DD")');

  if (fields.length > 0) {
    const err = new Error(`Missing / invalid: ${fields.join(", ")}`);
    err.fields = fields;
    throw err;
  }

  const minGpa = coerceNumber(form.minGpa, null);
  const listingStatus = (form.listingStatus || "draft").toLowerCase();

  const payload = {
    name,
    university,
    country: String(form.country ?? "").trim(),
    city: String(form.city ?? "").trim(),
    major: String(form.major ?? "").trim(),
    ranking_band: "",
    degree_level: degree_level || "Other",
    tuition: coerceNumber(form.tuition, 0),
    living_cost: coerceNumber(form.livingCost, 0),
    duration_years: 0,
    duration_months: 0,
    scholarship: false,
    internship: false,
    eligible: true,
    is_active: listingStatus === "live",
  };

  if (intake) {
    payload.intake_season = intake.season;
    payload.intake_year = intake.year;
  }

  if (minGpa != null) payload.min_gpa = minGpa;
  if (deadlineResult.value) payload.deadline = deadlineResult.value;

  payload.listing_details = formToListingDetails(form);

  return payload;
}

/**
 * Snapshot of free-form editor fields that the backend stores verbatim in
 * `Program.listing_details` (JSON). Keep the keys identical to the form
 * fields so re-hydrating is a direct spread.
 */
export function formToListingDetails(form) {
  const keys = [
    "programDescription",
    "researchTags",
    "websiteUrl",
    "priorDegree",
    "acceptableMajors",
    "greGeneral",
    "greSubject",
    "toeflMin",
    "ieltsMin",
    "englishExemption",
    "deadlinesText",
    "documentsSectionText",
    "questionsSectionText",
    "rubricResearch",
    "rubricSop",
    "rubricAcademic",
    "rubricLor",
    "rubricTests",
    "feeAmount",
    "feeWaiver",
    "funding",
    "stipend",
    "visibilityLabel",
    "contactEmail",
    "dgsName",
    "coordinatorNote",
    "keyDatesText",
    "complianceIntro",
    "listingStatus",
  ];
  const out = {};
  for (const k of keys) {
    if (form[k] !== undefined) out[k] = form[k];
  }
  return out;
}

/**
 * Inverse of {@link formToListingDetails}: back-fill a listing form from a
 * backend `Program` row. Scalar fields (title, degree, intake) come from the
 * dedicated columns; everything else comes from `listing_details`.
 */
export function programToForm(program, base = {}) {
  const details = (program && program.listing_details) || {};
  const intake = program?.intake_term ? String(program.intake_term) : "";
  return {
    ...base,
    programTitle: program?.name ?? base.programTitle ?? "",
    degreeLevel: program?.degree_level ?? base.degreeLevel ?? "",
    entryTerm: intake || base.entryTerm || "",
    listingStatus: details.listingStatus ?? (program?.is_active ? "live" : "draft"),
    country: program?.country ?? base.country ?? "",
    city: program?.city ?? base.city ?? "",
    major: program?.major ?? base.major ?? "",
    tuition: program?.tuition != null && program.tuition !== 0 ? String(program.tuition) : (base.tuition ?? ""),
    livingCost:
      program?.living_cost != null && program.living_cost !== 0
        ? String(program.living_cost)
        : (base.livingCost ?? ""),
    deadline: program?.deadline ?? base.deadline ?? "",
    programDescription: details.programDescription ?? "",
    researchTags: details.researchTags ?? "",
    websiteUrl: details.websiteUrl ?? "",
    priorDegree: details.priorDegree ?? "",
    acceptableMajors: details.acceptableMajors ?? "",
    minGpa: program?.min_gpa != null ? String(program.min_gpa) : (base.minGpa ?? ""),
    greGeneral: details.greGeneral ?? "",
    greSubject: details.greSubject ?? "",
    toeflMin: details.toeflMin ?? "",
    ieltsMin: details.ieltsMin ?? "",
    englishExemption: details.englishExemption ?? "",
    deadlinesText: details.deadlinesText ?? "",
    documentsSectionText: details.documentsSectionText ?? "",
    questionsSectionText: details.questionsSectionText ?? "",
    rubricResearch: details.rubricResearch ?? 30,
    rubricSop: details.rubricSop ?? 20,
    rubricAcademic: details.rubricAcademic ?? 20,
    rubricLor: details.rubricLor ?? 15,
    rubricTests: details.rubricTests ?? 15,
    feeAmount: details.feeAmount ?? "",
    feeWaiver: details.feeWaiver ?? "",
    funding: details.funding ?? "",
    stipend: details.stipend ?? "",
    visibilityLabel: details.visibilityLabel ?? "",
    contactEmail: details.contactEmail ?? "",
    dgsName: details.dgsName ?? "",
    coordinatorNote: details.coordinatorNote ?? "",
    keyDatesText: details.keyDatesText ?? "",
    complianceIntro: details.complianceIntro ?? "",
  };
}

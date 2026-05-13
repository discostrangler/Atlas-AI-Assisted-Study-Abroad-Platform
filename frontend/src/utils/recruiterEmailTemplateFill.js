/**
 * Fill [Placeholder] segments in recruiter email templates.
 */

/**
 * @param {string} listingTitle e.g. "PhD Computer Science · Fall 2026"
 */
export function parseListingTitleForTemplates(listingTitle) {
  const parts = (listingTitle || "").split("·").map((s) => s.trim());
  const main = parts[0] || (listingTitle || "").trim();
  const term = parts[1] || "";
  const m = main.match(/^(Ph\.?D\.?|M\.?S\.?|M\.?A\.?|B\.?S\.?|B\.?A\.?)\s+(.+)$/i);
  if (!m) {
    return {
      programName: main,
      field: main,
      degreeLevelLabel: "PhD",
      term,
    };
  }
  const deg = m[1].toUpperCase();
  let degreeLevelLabel = "PhD";
  if (deg.startsWith("PH")) degreeLevelLabel = "PhD";
  else if (deg.startsWith("M")) degreeLevelLabel = "Master's";
  else if (deg.startsWith("B")) degreeLevelLabel = "Bachelor's";
  const field = m[2];
  return { programName: main, field, degreeLevelLabel, term };
}

/** Map backend `degree_level` (free text) → display label for templates. */
function degreeLevelLabelFor(rawDegree) {
  const s = String(rawDegree || "").toLowerCase();
  if (s.includes("phd") || s.includes("doctor")) return "PhD";
  if (s.includes("master")) return "Master's";
  if (s.includes("bachelor")) return "Bachelor's";
  if (s.includes("mba")) return "MBA";
  return rawDegree || "your program";
}

/** Try to derive a "field of study" from a program name like "MS in Data Science". */
function fieldFromProgramName(name) {
  if (!name) return "";
  return (
    name
      .replace(/^(ph\.?d\.?|ms|m\.?s\.?|m\.?a\.?|m\.?eng|master(?:'s)?(?:\s+of)?|b\.?s\.?|b\.?a\.?|bachelor(?:'s)?(?:\s+of)?|mba)\s+(?:in\s+|of\s+)?/i, "")
      .trim() || name
  );
}

/**
 * @param {object[]} rows Selected application rows from the inbox
 * @param {string} listingTitle Fallback page-level title (used when rows lack data)
 * @param {object|null} currentUser
 * @returns {Record<string, string>}
 */
export function buildEmailTemplateVars(rows, listingTitle, currentUser) {
  const safeRows = Array.isArray(rows) ? rows.filter(Boolean) : [];

  const programNames = new Set(safeRows.map((r) => r.program).filter(Boolean));
  const universities = new Set(safeRows.map((r) => r.programUniversity).filter(Boolean));
  const degreeLevels = new Set(safeRows.map((r) => r.programDegreeLevel).filter(Boolean));

  let programName;
  let field;
  let degreeLevelLabel;
  let term;

  if (programNames.size === 1) {
    const onlyName = [...programNames][0];
    programName = onlyName;
    field = fieldFromProgramName(onlyName);
  } else if (safeRows.length === 0) {
    const parsed = parseListingTitleForTemplates(listingTitle);
    programName = parsed.programName;
    field = parsed.field;
    term = parsed.term;
  } else {
    programName = "your program";
    field = "your field";
  }

  if (degreeLevels.size === 1) {
    degreeLevelLabel = degreeLevelLabelFor([...degreeLevels][0]);
  } else if (!degreeLevelLabel) {
    degreeLevelLabel = "your program";
  }

  if (!term) {
    const parsed = parseListingTitleForTemplates(listingTitle);
    term = parsed.term;
  }

  const recruiterProfile = currentUser?.profile || {};
  const org =
    (universities.size === 1 ? [...universities][0] : null) ||
    recruiterProfile.university_name ||
    "Your institution";
  const recruiterName = currentUser?.full_name || "Graduate Admissions";
  const title = recruiterProfile.job_title || recruiterProfile.title || "Graduate Admissions";

  const applicantName =
    safeRows.length === 1 ? safeRows[0].name : safeRows.length > 1 ? "applicant" : "Applicant";

  const today = new Date();
  const formatLong = (date) =>
    date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  return {
    "Applicant Name": applicantName,
    "Program Name": programName,
    Field: field,
    Organization: org,
    University: org,
    "Bachelor's / Master's / PhD": degreeLevelLabel,
    "Recruiter Name": recruiterName,
    Title: title,
    Date: formatLong(today),
    "Confirmation Deadline": formatLong(new Date(today.getTime() + 14 * 86400000)),
    "Date and Time": "TBD — reply with your availability",
    "In-person / Online via Zoom/Teams": "Online via Zoom",
    "30–45": "35",
    Link: "https://portal.example.edu/enroll",
    "Acceptance Deadline": formatLong(new Date(today.getTime() + 21 * 86400000)),
    "Start Term, e.g. Fall 2026": term || "Fall 2026",
    "Next Term, e.g. Spring 2027": "Spring 2027",
    Year: String(today.getFullYear()),
  };
}

/**
 * Replace [Key] placeholders; longer keys first to avoid partial overlaps.
 * @param {string} text
 * @param {Record<string, string>} vars
 */
export function fillBracketPlaceholders(text, vars) {
  if (!text) return "";
  const keys = Object.keys(vars).sort((a, b) => b.length - a.length);
  let out = text;
  for (const key of keys) {
    const val = vars[key];
    if (val == null) continue;
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`\\[${escaped}\\]`, "g"), String(val));
  }
  return out;
}

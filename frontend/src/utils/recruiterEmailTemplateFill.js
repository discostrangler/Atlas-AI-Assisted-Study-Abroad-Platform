/**
 * Fill [Placeholder] segments in recruiter email templates.
 */

/**
 * @param {string} listingTitle e.g. "PhD Computer Science · Fall 2026"
 */
export function parseListingTitleForTemplates(listingTitle) {
  const parts = listingTitle.split("·").map((s) => s.trim());
  const main = parts[0] || listingTitle.trim();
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

/**
 * @param {object[]} rows Selected application rows
 * @param {string} listingTitle
 * @param {object|null} currentUser
 * @returns {Record<string, string>}
 */
export function buildEmailTemplateVars(rows, listingTitle, currentUser) {
  const parsed = parseListingTitleForTemplates(listingTitle);
  const org = currentUser?.profile?.university_name || "Your institution";
  const recruiterName = currentUser?.full_name || "Graduate Admissions";
  const title = currentUser?.profile?.title || "Graduate Admissions";

  const applicantName =
    rows.length === 1 ? rows[0].name : rows.length > 1 ? "applicant" : "Applicant";

  return {
    "Applicant Name": applicantName,
    "Program Name": parsed.programName,
    Field: parsed.field,
    Organization: org,
    "Bachelor's / Master's / PhD": parsed.degreeLevelLabel,
    "Recruiter Name": recruiterName,
    Title: title,
    Date: "May 1, 2026",
    "Confirmation Deadline": "April 20, 2026",
    "Date and Time": "TBD — reply with your availability",
    "In-person / Online via Zoom/Teams": "Online via Zoom",
    // en-dash inside brackets in template: "approximately [30–45] minutes"
    "30–45": "35",
    Link: "https://portal.example.edu/enroll",
    "Acceptance Deadline": "April 15, 2026",
    "Start Term, e.g. Fall 2026": parsed.term || "Fall 2026",
    "Next Term, e.g. Spring 2027": "Spring 2027",
    Year: "2026",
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

/**
 * Best-effort extraction from pasted brochure text: regex/heuristics only (no ML/agents).
 * Merge result into form state with { ...form, ...parsed }.
 */
export function parseListingFromFreeText(raw) {
  const text = (raw || "").trim();
  if (!text) return {};

  const out = {};

  const phd = text.match(/\bPh\.?\s*D\.?\b/i);
  const ms = text.match(/\bM\.?\s*S\.?\b|\bMaster'?s\b/i);
  if (phd && !ms) out.degreeLevel = "Ph.D.";
  else if (ms && !phd) out.degreeLevel = "M.S.";

  const fall = text.match(/\bFall\s+20\d{2}\b/i);
  const spring = text.match(/\bSpring\s+20\d{2}\b/i);
  if (fall) out.entryTerm = fall[0];
  else if (spring) out.entryTerm = spring[0];

  const gpa = text.match(/(?:minimum|min\.?)\s+GPA[^0-9]{0,12}(\d(?:\.\d+)?)/i);
  if (gpa) out.minGpa = gpa[1];

  const toefl = text.match(/TOEFL[^0-9]{0,24}(\d{2,3})\b/i);
  if (toefl) out.toeflMin = toefl[1];

  const ielts = text.match(/IELTS[^0-9]{0,24}(\d(?:\.\d)?)\b/i);
  if (ielts) out.ieltsMin = ielts[1];

  const url = text.match(/https?:\/\/[^\s)]+/i);
  if (url) out.websiteUrl = url[0].replace(/[.,;]+$/, "");

  const fee = text.match(/\$(\d{2,4})\b/);
  if (fee) out.feeAmount = `$${fee[1]}`;

  const firstLine = text.split(/\n/).find((l) => l.trim().length > 0);
  if (firstLine && firstLine.length < 120 && /program|computer|science|engineering|statistics|Ph\.?\s*D/i.test(firstLine)) {
    out.programTitle = firstLine.trim();
  }

  return out;
}

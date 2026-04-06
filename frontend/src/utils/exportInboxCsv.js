import { DEGREE_BADGE_LABELS, INBOX_LISTING_TITLE, INBOX_STATUS_LABELS } from "../data/recruiterMockInbox";

/**
 * RFC 4180-style cell escaping for CSV.
 * @param {unknown} value
 */
export function csvEscapeCell(value) {
  if (value == null) return "";
  const s = String(value);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * Rows to export: if anything is selected, export those applications (full rows, in selection order).
 * Otherwise export the current filtered + sorted list.
 *
 * @param {object[]} filtered
 * @param {Set<string>} selectedIds
 * @param {object[]} allRows
 */
export function resolveInboxRowsForExport(filtered, selectedIds, allRows) {
  if (selectedIds.size > 0) {
    const byId = new Map(allRows.map((r) => [r.id, r]));
    return [...selectedIds].map((id) => byId.get(id)).filter(Boolean);
  }
  return filtered;
}

/** @param {object[]} rows */
export function buildInboxCsv(rows) {
  const headers = [
    "Listing",
    "Application ID",
    "Name",
    "Email",
    "Degree",
    "Program",
    "Round",
    "Stage",
    "Country",
    "Prior school",
    "GPA",
    "Residency",
    "Rubric score",
    "Submitted",
    "LOR received",
    "LOR required",
    "Completeness %",
    "Reviewers",
    "Offer",
    "Waitlist rank",
  ];

  const lines = [headers.join(",")];

  for (const row of rows) {
    const stage = INBOX_STATUS_LABELS[row.status] ?? row.status;
    const rubric = row.rubricScore != null ? String(row.rubricScore) : "";
    const offer = row.offerLine ?? "";
    const reviewers = row.reviewerLine ?? "";
    const waitlist = row.waitlistRank != null ? String(row.waitlistRank) : "";

    lines.push(
      [
        csvEscapeCell(INBOX_LISTING_TITLE),
        csvEscapeCell(row.id),
        csvEscapeCell(row.name),
        csvEscapeCell(row.email ?? ""),
        csvEscapeCell(row.degree ? DEGREE_BADGE_LABELS[row.degree] ?? row.degree : ""),
        csvEscapeCell(row.program),
        csvEscapeCell(row.degree === "phd" ? "—" : (row.roundLabel ?? "")),
        csvEscapeCell(stage),
        csvEscapeCell(row.country),
        csvEscapeCell(row.priorSchool),
        csvEscapeCell(row.gpa),
        csvEscapeCell(row.residency),
        csvEscapeCell(rubric),
        csvEscapeCell(row.submittedAt),
        csvEscapeCell(row.lorReceived),
        csvEscapeCell(row.lorRequired),
        csvEscapeCell(row.completenessPct),
        csvEscapeCell(reviewers),
        csvEscapeCell(offer),
        csvEscapeCell(waitlist),
      ].join(","),
    );
  }

  return lines.join("\r\n");
}

export function inboxExportFilename() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `atlas-inbox-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.csv`;
}

/**
 * UTF-8 BOM so Excel opens non-ASCII names correctly on Windows.
 * @param {string} filename
 * @param {string} csvContent
 */
export function downloadUtf8Csv(filename, csvContent) {
  const blob = new Blob(["\uFEFF", csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

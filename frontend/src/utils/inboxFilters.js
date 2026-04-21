/**
 * Two-layer inbox filters: degree drives which round keys are valid.
 */

/** @typedef {'all'|'ug'|'mba'|'msc'|'phd'} DegreeFilterId */

export const INBOX_DEGREE_FILTERS = [
  { id: "all", label: "All" },
  { id: "ug", label: "Undergraduate" },
  { id: "mba", label: "MBA" },
  { id: "msc", label: "Master's" },
  { id: "phd", label: "PhD" },
];

/**
 * Round pills for the current degree. PhD uses none (UI hides the row).
 * @param {string} degreeId
 * @returns {{ id: string, label: string }[]}
 */
export function getRoundOptionsForDegree(degreeId) {
  if (degreeId === "all") {
    return [
      { id: "all", label: "All rounds" },
      { id: "early", label: "Early" },
      { id: "regular", label: "Regular" },
      { id: "final", label: "Final / Rolling" },
    ];
  }
  if (degreeId === "ug") {
    return [
      { id: "all", label: "All rounds" },
      { id: "ed", label: "ED" },
      { id: "ea", label: "EA" },
      { id: "rd", label: "RD" },
      { id: "rolling", label: "Rolling" },
    ];
  }
  if (degreeId === "mba") {
    return [
      { id: "all", label: "All rounds" },
      { id: "r1", label: "Round 1" },
      { id: "r2", label: "Round 2" },
      { id: "r3", label: "Round 3" },
      { id: "final", label: "Final" },
    ];
  }
  if (degreeId === "msc") {
    return [
      { id: "all", label: "All rounds" },
      { id: "r1", label: "Round 1" },
      { id: "r2", label: "Round 2" },
      { id: "final", label: "Final" },
    ];
  }
  return [];
}

/**
 * @param {object[]} rows
 * @param {{
 *   degreeFilter: string,
 *   roundFilter: string,
 *   statusFilter: string,
 *   residencyFilter: string,
 *   lorFilter: string,
 *   query: string,
 * }} f
 */
export function applyInboxFilters(rows, f) {
  let list = [...rows];

  if (f.degreeFilter && f.degreeFilter !== "all") {
    list = list.filter((r) => r.degree === f.degreeFilter);
  }

  if (f.degreeFilter !== "phd") {
    if (f.roundFilter && f.roundFilter !== "all") {
      if (f.degreeFilter === "all") {
        list = list.filter((r) => {
          if (r.degree === "phd") return false;
          return r.roundGroupForAll === f.roundFilter;
        });
      } else {
        list = list.filter((r) => r.roundKey === f.roundFilter);
      }
    }
  }

  if (f.statusFilter && f.statusFilter !== "all") {
    list = list.filter((r) => r.status === f.statusFilter);
  }

  if (f.residencyFilter === "intl") list = list.filter((r) => r.residency === "intl");
  if (f.residencyFilter === "domestic") list = list.filter((r) => r.residency === "domestic");

  if (f.lorFilter === "complete") {
    list = list.filter((r) => r.lorReceived >= r.lorRequired);
  }
  if (f.lorFilter === "incomplete") {
    list = list.filter((r) => r.lorReceived < r.lorRequired);
  }

  const q = (f.query || "").trim().toLowerCase();
  if (q) {
    list = list.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.country.toLowerCase().includes(q) ||
        r.priorSchool.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q),
    );
  }

  return list;
}

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import PageHero from "../components/PageHero";
import {
  INBOX_ROUND_FILTERS,
  INBOX_STATUS_LABELS,
  RECRUITER_MOCK_INBOX,
} from "../data/recruiterMockInbox";

const STATUS_FILTER_IDS = ["all", "submitted", "under_review", "offer", "waitlist", "reject"];

function statusBadgeClass(status) {
  const map = {
    submitted: "rin-badge rin-badge--submitted",
    under_review: "rin-badge rin-badge--review",
    offer: "rin-badge rin-badge--offer",
    waitlist: "rin-badge rin-badge--waitlist",
    reject: "rin-badge rin-badge--reject",
  };
  return map[status] || "rin-badge";
}

export default function RecruiterInboxPage() {
  const [query, setQuery] = useState("");
  const [roundFilter, setRoundFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [completenessFilter, setCompletenessFilter] = useState("all");
  const [selected, setSelected] = useState(() => new Set());

  const countries = useMemo(() => {
    const u = new Set(RECRUITER_MOCK_INBOX.map((r) => r.country));
    return Array.from(u).sort();
  }, []);

  const filtered = useMemo(() => {
    let list = RECRUITER_MOCK_INBOX;
    if (roundFilter !== "all") {
      list = list.filter((r) => r.roundKey === roundFilter);
    }
    if (statusFilter !== "all") {
      list = list.filter((r) => r.status === statusFilter);
    }
    if (countryFilter !== "all") {
      list = list.filter((r) => r.country === countryFilter);
    }
    if (completenessFilter === "complete") {
      list = list.filter((r) => r.completenessPct >= 100 && r.lorReceived >= r.lorRequired);
    }
    if (completenessFilter === "incomplete") {
      list = list.filter((r) => r.completenessPct < 100 || r.lorReceived < r.lorRequired);
    }
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.program.toLowerCase().includes(q) ||
          r.priorSchool.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q)
      );
    }
    return list;
  }, [roundFilter, statusFilter, countryFilter, completenessFilter, query]);

  const allVisibleIds = filtered.map((r) => r.id);
  const allSelected =
    allVisibleIds.length > 0 && allVisibleIds.every((id) => selected.has(id));

  function toggleAll() {
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(allVisibleIds));
    }
  }

  function toggleOne(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function bulkMessage(action) {
    const n = selected.size;
    window.alert(
      n === 0
        ? "Select at least one application."
        : `${action}: ${n} application(s) selected (not wired to API yet).`
    );
  }

  return (
    <>
      <PageHero
        eyebrow="Recruiter"
        title="Applications inbox"
        summary="Review incoming applications: filter by round, status, and completeness; see rubric totals and LOR progress; use bulk actions when multiple rows are selected."
      />

      <div className="rin-toolbar">
        <label className="rin-search">
          <input
            type="search"
            className="rin-search-input"
            aria-label="Search by name, program, school, or ID"
            placeholder="Search name, program, school, application ID…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="rin-filters">
          <label className="rin-filter-field">
            <span className="rin-filter-label">Round</span>
            <select
              className="rin-select"
              value={roundFilter}
              onChange={(e) => setRoundFilter(e.target.value)}
              aria-label="Filter by round"
            >
              {INBOX_ROUND_FILTERS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="rin-filter-field">
            <span className="rin-filter-label">Status</span>
            <select
              className="rin-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="all">All statuses</option>
              {STATUS_FILTER_IDS.filter((s) => s !== "all").map((s) => (
                <option key={s} value={s}>
                  {INBOX_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="rin-filter-field">
            <span className="rin-filter-label">Country</span>
            <select
              className="rin-select"
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              aria-label="Filter by country"
            >
              <option value="all">All countries</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="rin-filter-field">
            <span className="rin-filter-label">Completeness</span>
            <select
              className="rin-select"
              value={completenessFilter}
              onChange={(e) => setCompletenessFilter(e.target.value)}
              aria-label="Filter by completeness"
            >
              <option value="all">All</option>
              <option value="complete">Complete (100% + LORs)</option>
              <option value="incomplete">Incomplete</option>
            </select>
          </label>
        </div>
      </div>

      {selected.size > 0 && (
        <div className="rin-bulk-bar" role="region" aria-label="Bulk actions">
          <span className="rin-bulk-count">{selected.size} selected</span>
          <div className="rin-bulk-actions">
            <button type="button" className="button button-secondary" onClick={() => bulkMessage("Assign reviewers")}>
              Assign reviewers
            </button>
            <button type="button" className="button button-secondary" onClick={() => bulkMessage("Move stage")}>
              Move stage
            </button>
            <button type="button" className="button button-secondary" onClick={() => bulkMessage("Send email")}>
              Email
            </button>
            <button type="button" className="button-link" onClick={() => setSelected(new Set())}>
              Clear selection
            </button>
          </div>
        </div>
      )}

      <div className="rin-table-wrap" role="region" aria-label="Applications">
        <table className="rin-table">
          <thead>
            <tr>
              <th scope="col" className="rin-col-check">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  aria-label="Select all visible rows"
                />
              </th>
              <th scope="col">Applicant</th>
              <th scope="col">Program</th>
              <th scope="col">Round</th>
              <th scope="col">Status</th>
              <th scope="col" className="rin-num">
                Complete
              </th>
              <th scope="col">Country</th>
              <th scope="col">Prior school</th>
              <th scope="col">LOR</th>
              <th scope="col" className="rin-num">
                Score
              </th>
              <th scope="col">Submitted</th>
              <th scope="col" className="rin-col-actions">
                Open
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={12} className="rin-empty">
                  No applications match your filters.
                </td>
              </tr>
            ) : (
              filtered.map((row) => (
                <tr key={row.id} className={selected.has(row.id) ? "rin-row--selected" : undefined}>
                  <td className="rin-col-check">
                    <input
                      type="checkbox"
                      checked={selected.has(row.id)}
                      onChange={() => toggleOne(row.id)}
                      aria-label={`Select ${row.name}`}
                    />
                  </td>
                  <td>
                    <div className="rin-name-cell">
                      <Link to={`/inbox/${row.id}`} className="rin-name-link">
                        {row.name}
                      </Link>
                      <span className="rin-id">{row.id}</span>
                    </div>
                  </td>
                  <td>{row.program}</td>
                  <td className="rin-muted">{row.roundLabel}</td>
                  <td>
                    <span className={statusBadgeClass(row.status)}>{INBOX_STATUS_LABELS[row.status]}</span>
                  </td>
                  <td className="rin-num">
                    <span className={row.completenessPct < 100 ? "rin-pct--warn" : ""}>{row.completenessPct}%</span>
                  </td>
                  <td>{row.country}</td>
                  <td className="rin-muted rin-ellipsis" title={row.priorSchool}>
                    {row.priorSchool}
                  </td>
                  <td className="rin-num rin-lor">
                    {row.lorReceived}/{row.lorRequired}
                    {row.lorReceived < row.lorRequired ? <span className="rin-lor-warn"> ●</span> : null}
                  </td>
                  <td className="rin-num rin-score">{row.rubricScore != null ? row.rubricScore.toFixed(1) : "—"}</td>
                  <td className="rin-muted">{row.submittedAt}</td>
                  <td className="rin-col-actions">
                    <Link to={`/inbox/${row.id}`} className="button button-secondary rin-btn-compact">
                      File
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="rin-footnote">
        Showing {filtered.length} of {RECRUITER_MOCK_INBOX.length} mock applications. Rubric score is out of 10; committee workflow not connected yet.
      </p>
    </>
  );
}

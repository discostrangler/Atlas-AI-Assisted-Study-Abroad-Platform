import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import PageHero from "../components/PageHero";
import {
  INBOX_DEADLINE_COUNTDOWN,
  INBOX_DEADLINE_LINE,
  INBOX_LISTING_TITLE,
  INBOX_METRICS_DEADLINE_HINT,
  INBOX_ROUND_FILTERS,
  INBOX_SORT_OPTIONS,
  KANBAN_COLUMNS,
  RECRUITER_MOCK_INBOX,
} from "../data/recruiterMockInbox";

function lorTone(row) {
  if (row.lorReceived >= row.lorRequired) return "complete";
  if (row.lorReceived === 0) return "missing";
  return "partial";
}

function sortRows(list, sortId) {
  const copy = [...list];
  if (sortId === "name_asc") copy.sort((a, b) => a.name.localeCompare(b.name));
  else if (sortId === "score_desc")
    copy.sort((a, b) => (b.rubricScore ?? -1) - (a.rubricScore ?? -1));
  else copy.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  return copy;
}

export default function RecruiterInboxPage() {
  const [query, setQuery] = useState("");
  const [roundFilter, setRoundFilter] = useState("all");
  const [residencyFilter, setResidencyFilter] = useState("all");
  const [lorFilter, setLorFilter] = useState("all");
  const [sortId, setSortId] = useState("submitted_desc");
  const [selected, setSelected] = useState(() => new Set());

  const filtered = useMemo(() => {
    let list = RECRUITER_MOCK_INBOX;
    if (roundFilter !== "all") {
      list = list.filter((r) => r.roundKey === roundFilter);
    }
    if (residencyFilter === "intl") list = list.filter((r) => r.residency === "intl");
    if (residencyFilter === "domestic") list = list.filter((r) => r.residency === "domestic");
    if (lorFilter === "complete") {
      list = list.filter((r) => r.lorReceived >= r.lorRequired);
    }
    if (lorFilter === "incomplete") {
      list = list.filter((r) => r.lorReceived < r.lorRequired);
    }
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.country.toLowerCase().includes(q) ||
          r.priorSchool.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q),
      );
    }
    return sortRows(list, sortId);
  }, [roundFilter, residencyFilter, lorFilter, query, sortId]);

  const columns = useMemo(() => {
    const map = new Map(KANBAN_COLUMNS.map((c) => [c.statusKey, []]));
    for (const row of filtered) {
      const bucket = map.get(row.status);
      if (bucket) bucket.push(row);
    }
    return KANBAN_COLUMNS.map((col) => ({
      ...col,
      rows: map.get(col.statusKey) || [],
    }));
  }, [filtered]);

  const metrics = useMemo(() => {
    const awaiting = filtered.filter((r) => r.status === "under_review").length;
    const unassigned = filtered.filter(
      (r) => r.status === "under_review" && (r.reviewerLine || "").includes("Unassigned"),
    ).length;
    const offers = filtered.filter((r) => r.status === "offer").length;
    const accepted = filtered.filter((r) => (r.offerLine || "").includes("Accepted")).length;
    const lorInc = filtered.filter((r) => r.lorReceived < r.lorRequired).length;
    return [
      { label: "Total in view", value: filtered.length, hint: `${RECRUITER_MOCK_INBOX.length} in demo set` },
      { label: "Awaiting review", value: awaiting, hint: unassigned ? `${unassigned} unassigned` : "All assigned" },
      { label: "Offers sent", value: offers, hint: accepted ? `${accepted} accepted` : "None accepted yet" },
      { label: "LOR incomplete", value: lorInc, hint: "Missing or partial LORs" },
      { label: "Days to R2 deadline", value: INBOX_DEADLINE_COUNTDOWN, hint: INBOX_METRICS_DEADLINE_HINT },
    ];
  }, [filtered]);

  const allVisibleIds = filtered.map((r) => r.id);
  const allSelected = allVisibleIds.length > 0 && allVisibleIds.every((id) => selected.has(id));

  function toggleAll() {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(allVisibleIds));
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
      n === 0 ? "Select at least one application." : `${action}: ${n} selected (API not wired).`,
    );
  }

  return (
    <>
      <PageHero
        eyebrow="Recruiter"
        title={`Applications — ${INBOX_LISTING_TITLE}`}
        summary={INBOX_DEADLINE_LINE}
      />

      <div className="rin-page-actions">
        <button type="button" className="button button-secondary" onClick={() => bulkMessage("Export CSV")}>
          Export CSV
        </button>
        <button type="button" className="button button-secondary" onClick={() => bulkMessage("Email selected")}>
          Email selected
        </button>
        <button type="button" className="button" onClick={() => bulkMessage("Assign reviewers")}>
          Assign reviewers
        </button>
      </div>

      <div className="rin-metric-grid" aria-label="Pipeline metrics">
        {metrics.map((m) => (
          <article key={m.label} className="rin-metric-card">
            <p className="rin-metric-label">{m.label}</p>
            <p className="rin-metric-value">{typeof m.value === "number" ? m.value : m.value}</p>
            <p className="rin-metric-hint">{m.hint}</p>
          </article>
        ))}
      </div>

      <div className="rin-toolbar rin-toolbar--kanban">
        <label className="rin-search rin-search--wide">
          <input
            type="search"
            className="rin-search-input"
            aria-label="Search by name, country, or prior institution"
            placeholder="Search name, country, prior school…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>

        <div className="rin-filter-groups">
          <div className="rin-pill-row" role="group" aria-label="Round">
            {INBOX_ROUND_FILTERS.map((o) => (
              <button
                key={o.id}
                type="button"
                className={`rin-pill ${roundFilter === o.id ? "rin-pill--active" : ""}`}
                onClick={() => setRoundFilter(o.id)}
              >
                {o.label}
              </button>
            ))}
          </div>
          <div className="rin-pill-row" role="group" aria-label="Residency">
            <button
              type="button"
              className={`rin-pill ${residencyFilter === "all" ? "rin-pill--active" : ""}`}
              onClick={() => setResidencyFilter("all")}
            >
              All applicants
            </button>
            <button
              type="button"
              className={`rin-pill ${residencyFilter === "intl" ? "rin-pill--active" : ""}`}
              onClick={() => setResidencyFilter("intl")}
            >
              International
            </button>
            <button
              type="button"
              className={`rin-pill ${residencyFilter === "domestic" ? "rin-pill--active" : ""}`}
              onClick={() => setResidencyFilter("domestic")}
            >
              Domestic
            </button>
          </div>
        </div>

        <div className="rin-filters rin-filters--row">
          <label className="rin-filter-field">
            <span className="rin-filter-label">LOR</span>
            <select
              className="rin-select"
              value={lorFilter}
              onChange={(e) => setLorFilter(e.target.value)}
              aria-label="Filter by LOR completeness"
            >
              <option value="all">All</option>
              <option value="complete">Complete</option>
              <option value="incomplete">Incomplete</option>
            </select>
          </label>
          <label className="rin-filter-field">
            <span className="rin-filter-label">Sort</span>
            <select className="rin-select" value={sortId} onChange={(e) => setSortId(e.target.value)} aria-label="Sort">
              {INBOX_SORT_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {selected.size > 0 && (
        <div className="rin-bulk-bar" role="region" aria-label="Bulk actions">
          <span className="rin-bulk-count">{selected.size} selected</span>
          <div className="rin-bulk-actions">
            <button type="button" className="button button-secondary" onClick={() => bulkMessage("Move stage")}>
              Move stage
            </button>
            <button type="button" className="button button-secondary" onClick={() => bulkMessage("Assign reviewers")}>
              Assign reviewers
            </button>
            <button type="button" className="button button-secondary" onClick={() => bulkMessage("Send email")}>
              Send email
            </button>
            <button type="button" className="button button-secondary" onClick={() => bulkMessage("Export")}>
              Export
            </button>
            <button type="button" className="button-link" onClick={() => setSelected(new Set())}>
              Clear selection
            </button>
          </div>
        </div>
      )}

      <div className="rin-kanban-head">
        <label className="rin-kanban-select-all">
          <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all visible cards" />
          <span>Select all in view</span>
        </label>
      </div>

      <div className="rin-kanban" role="region" aria-label="Application pipeline">
        {columns.map((col) => (
          <section key={col.statusKey} className="rin-kan-col">
            <header className="rin-kan-col-head">
              <h2 className="rin-kan-col-title">{col.title}</h2>
              <span className="rin-kan-col-count">{col.rows.length}</span>
              <p className="rin-kan-col-sub">{col.subtitle}</p>
            </header>
            <div className="rin-kan-col-body">
              {col.rows.length === 0 ? (
                <p className="rin-kan-empty">No applications</p>
              ) : (
                col.rows.map((row) => (
                  <article
                    key={row.id}
                    className={`rin-kan-card ${row.status === "reject" ? "rin-kan-card--dimmed" : ""} ${
                      selected.has(row.id) ? "rin-kan-card--selected" : ""
                    }`}
                  >
                    <div className="rin-kan-card-top">
                      <input
                        type="checkbox"
                        checked={selected.has(row.id)}
                        onChange={() => toggleOne(row.id)}
                        aria-label={`Select ${row.name}`}
                      />
                      <div className="rin-kan-card-headlines">
                        <Link to={`/inbox/${row.id}`} className="rin-kan-name">
                          {row.name}
                        </Link>
                        <span className="rin-kan-id">{row.id}</span>
                      </div>
                    </div>
                    <p className="rin-kan-school">{row.priorSchool}</p>
                    <div className="rin-kan-meta-line">
                      <span>GPA {row.gpa}</span>
                      <span>{row.country}</span>
                    </div>
                    <div className="rin-kan-tags">
                      <span className="rin-kan-tag">{row.roundLabel}</span>
                      <span className={`rin-kan-tag rin-kan-tag--${row.residency}`}>
                        {row.residency === "intl" ? "Intl" : "Domestic"}
                      </span>
                    </div>
                    <div className={`rin-kan-lor rin-kan-lor--${lorTone(row)}`}>
                      LOR {row.lorReceived}/{row.lorRequired}
                    </div>
                    {row.status === "under_review" && row.reviewerLine ? (
                      <p className="rin-kan-meta">{row.reviewerLine}</p>
                    ) : null}
                    {row.status === "offer" && row.offerLine ? <p className="rin-kan-meta rin-kan-meta--offer">{row.offerLine}</p> : null}
                    {row.status === "waitlist" && row.waitlistRank != null ? (
                      <p className="rin-kan-meta">Position #{row.waitlistRank}</p>
                    ) : null}
                    <div className="rin-kan-scorebar" aria-label="Weighted rubric total">
                      <div
                        className="rin-kan-scorebar-fill"
                        style={{
                          width: `${row.rubricScore != null ? Math.min(100, (row.rubricScore / 10) * 100) : 0}%`,
                        }}
                      />
                    </div>
                    <p className="rin-kan-score-label">
                      {row.rubricScore != null ? `Score ${row.rubricScore.toFixed(1)} / 10` : "Not scored yet"}
                    </p>
                  </article>
                ))
              )}
            </div>
          </section>
        ))}
      </div>

      <p className="rin-footnote">
        Kanban columns match pipeline stage. Showing {filtered.length} of {RECRUITER_MOCK_INBOX.length} demo applications; API
        not connected.
      </p>
    </>
  );
}

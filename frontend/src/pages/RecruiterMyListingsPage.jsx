import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import PageHero from "../components/PageHero";
import { RECRUITER_MOCK_LISTINGS } from "../data/recruiterMockListings";
import { loadAllSavedListings, savedFormToTableRow } from "../utils/listingStorage";

const STATUS_OPTIONS = ["all", "live", "draft", "closed"];

function statusClass(status) {
  if (status === "live") return "rml-badge rml-badge--live";
  if (status === "draft") return "rml-badge rml-badge--draft";
  return "rml-badge rml-badge--closed";
}

function visibilityLabel(v) {
  return v === "invite_only" ? "Invite-only" : "Public";
}

function deadlineUrgency(days) {
  if (days == null) return "";
  if (days <= 14) return "rml-deadline--soon";
  if (days <= 30) return "rml-deadline--mid";
  return "";
}

export default function RecruiterMyListingsPage() {
  const location = useLocation();
  const [statusFilter, setStatusFilter] = useState("all");
  const [query, setQuery] = useState("");

  const mergedRows = useMemo(() => {
    const saved = loadAllSavedListings();
    const savedRows = [...saved]
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .map((s) => savedFormToTableRow(s.form, s.id));
    const savedIds = new Set(savedRows.map((r) => r.id));
    const mock = RECRUITER_MOCK_LISTINGS.filter((m) => !savedIds.has(m.id));
    return [...savedRows, ...mock];
  }, [location.key]);

  const rows = useMemo(() => {
    let list = mergedRows;
    if (statusFilter !== "all") {
      list = list.filter((r) => r.status === statusFilter);
    }
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.programName.toLowerCase().includes(q) ||
          r.degree.toLowerCase().includes(q) ||
          r.intakeTerm.toLowerCase().includes(q)
      );
    }
    return list;
  }, [mergedRows, statusFilter, query]);

  return (
    <>
      <PageHero
        eyebrow="Recruiter"
        title="My listings"
        summary="Saved listings (from “Save listing” on the editor) appear here together with demo rows; they are stored in this browser until the API is connected. Edit opens the listing form; duplicate and archive are stubs."
      />

      <div className="rml-toolbar">
        <label className="rml-search">
          <input
            type="search"
            className="rml-search-input"
            aria-label="Search listings"
            placeholder="Search by program, degree, or term…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="rml-filters" role="group" aria-label="Filter by status">
          {STATUS_OPTIONS.map((s) => (
            <button
              key={s}
              type="button"
              className={`rml-filter-chip ${statusFilter === s ? "rml-filter-chip--active" : ""}`}
              onClick={() => setStatusFilter(s)}
            >
              {s === "all" ? "All statuses" : s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
        <Link to="/programs/new" className="button">
          New listing
        </Link>
      </div>

      <div className="rml-table-wrap" role="region" aria-label="Program listings">
        <table className="rml-table">
          <thead>
            <tr>
              <th scope="col">Program</th>
              <th scope="col">Degree</th>
              <th scope="col">Intake</th>
              <th scope="col">Visibility</th>
              <th scope="col">Status</th>
              <th scope="col" className="rml-num">
                Applications
              </th>
              <th scope="col">Next deadline</th>
              <th scope="col" className="rml-actions-col">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="rml-empty">
                  No listings match your filters.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div className="rml-program-cell">
                      <div className="rml-program-name-row">
                        <span className="rml-program-name">{row.programName}</span>
                        {row._savedLocally ? (
                          <span className="rml-badge rml-badge--local" title="Stored in this browser only">
                            Local
                          </span>
                        ) : null}
                      </div>
                      <span className="rml-program-id">{row.id}</span>
                    </div>
                  </td>
                  <td>{row.degree}</td>
                  <td>{row.intakeTerm}</td>
                  <td>{visibilityLabel(row.visibility)}</td>
                  <td>
                    <span className={statusClass(row.status)}>{row.status}</span>
                  </td>
                  <td className="rml-num">{row.applicationsCount.toLocaleString()}</td>
                  <td>
                    <span
                      className={`rml-deadline ${deadlineUrgency(row.daysUntilDeadline)}`}
                      title={row.daysUntilDeadline != null ? `${row.daysUntilDeadline} days remaining` : undefined}
                    >
                      {row.nextDeadlineLabel}
                      {row.daysUntilDeadline != null && row.status === "live" ? (
                        <span className="rml-countdown"> ({row.daysUntilDeadline}d)</span>
                      ) : null}
                    </span>
                  </td>
                  <td className="rml-actions">
                    <Link to={`/programs/${row.id}`} className="button button-secondary rml-btn-compact">
                      Edit
                    </Link>
                    <button
                      type="button"
                      className="button button-secondary rml-btn-compact"
                      onClick={() => window.alert("Duplicate listing: will clone settings into a new draft (not wired yet).")}
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      className="button button-secondary rml-btn-compact"
                      onClick={() => window.alert("Archive listing: will hide from applicants and preserve history (not wired yet).")}
                    >
                      Archive
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="rml-footnote">
        Supplemental PDFs and notes live under{" "}
        <Link to="/recruiter/postings">Application details</Link>.
      </p>
    </>
  );
}

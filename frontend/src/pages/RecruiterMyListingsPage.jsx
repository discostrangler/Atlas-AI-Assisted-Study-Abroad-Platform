import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { deactivateProgram, getPrograms } from "../api/trackingApi";
import PageHero from "../components/PageHero";

const STATUS_OPTIONS = ["all", "live", "draft", "closed"];

function statusClass(status) {
  if (status === "live") return "rml-badge rml-badge--live";
  if (status === "draft") return "rml-badge rml-badge--draft";
  return "rml-badge rml-badge--closed";
}

function visibilityLabel(v) {
  return v === "invite_only" ? "Invite-only" : "Public";
}

/**
 * Map a backend Program row → My listings table row. All data comes from
 * Supabase; there is no localStorage draft store or mock fallback anymore.
 */
function backendProgramToRow(program) {
  const details = program.listing_details || {};
  const listingStatus = (details.listingStatus || "").toLowerCase();
  // Prefer the editor-set status, then fall back to the scalar `is_active`.
  let status;
  if (listingStatus === "live" || listingStatus === "draft" || listingStatus === "closed") {
    status = listingStatus;
  } else {
    status = program.is_active ? "live" : "closed";
  }
  const visibilityFreeText = (details.visibilityLabel || "").toLowerCase();
  const visibility = visibilityFreeText.includes("invite") ? "invite_only" : "public";
  const firstDeadlineLine = String(details.deadlinesText || "")
    .split("\n")
    .map((l) => l.trim())
    .find(Boolean);
  return {
    id: String(program.id),
    programName: program.name || "Untitled program",
    degree: program.degree_level || "—",
    intakeTerm: program.intake_term || "—",
    visibility,
    status,
    applicationsCount: 0,
    nextDeadlineLabel:
      program.deadline || (firstDeadlineLine
        ? firstDeadlineLine.length > 40
          ? `${firstDeadlineLine.slice(0, 37)}…`
          : firstDeadlineLine
        : "—"),
    daysUntilDeadline: null,
    _backendProgramId: program.id,
    _isActive: program.is_active,
  };
}

export default function RecruiterMyListingsPage({ currentUser }) {
  const location = useLocation();
  const [statusFilter, setStatusFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [backendRows, setBackendRows] = useState([]);
  const [backendState, setBackendState] = useState("idle");
  const [backendError, setBackendError] = useState("");
  const [refreshToken, setRefreshToken] = useState(0);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState("");

  useEffect(() => {
    let active = true;
    async function refresh() {
      setBackendState("loading");
      setBackendError("");
      try {
        const data = await getPrograms();
        if (!active) return;
        const isAdmin = currentUser?.role === "ADMIN" || currentUser?.is_superuser;
        const mine = (data.programs || []).filter((p) => {
          if (isAdmin) return true;
          if (p.created_by_user_id == null) return false;
          return p.created_by_user_id === currentUser?.id;
        });
        setBackendRows(mine.map(backendProgramToRow));
        setBackendState("ready");
      } catch (err) {
        if (!active) return;
        setBackendError(err?.message || "Failed to load programs");
        setBackendState("error");
      }
    }
    refresh();
    return () => {
      active = false;
    };
  }, [currentUser?.id, location.key, refreshToken]);

  const rows = useMemo(() => {
    let list = backendRows;
    if (statusFilter !== "all") {
      list = list.filter((r) => r.status === statusFilter);
    }
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.programName.toLowerCase().includes(q) ||
          r.degree.toLowerCase().includes(q) ||
          r.intakeTerm.toLowerCase().includes(q),
      );
    }
    return list;
  }, [backendRows, statusFilter, query]);

  function openArchiveModal(row) {
    setArchiveTarget(row);
    setArchiveError("");
    setArchiveBusy(false);
  }

  function closeArchiveModal() {
    if (archiveBusy) return;
    setArchiveTarget(null);
    setArchiveError("");
  }

  async function confirmArchive() {
    if (!archiveTarget) return;
    setArchiveBusy(true);
    setArchiveError("");
    try {
      await deactivateProgram(archiveTarget._backendProgramId);
      setArchiveTarget(null);
      setRefreshToken((v) => v + 1);
    } catch (e) {
      setArchiveError(e?.message || "Archive failed.");
    } finally {
      setArchiveBusy(false);
    }
  }

  useEffect(() => {
    if (!archiveTarget) return undefined;
    function onKey(e) {
      if (e.key === "Escape" && !archiveBusy) closeArchiveModal();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [archiveTarget, archiveBusy]);

  return (
    <>
      <PageHero
        eyebrow="Recruiter"
        title="My listings"
        summary="Every row here is stored in Atlas/Supabase (Program table). Only listings you created are shown. Archive hides a row from applicants without deleting history."
      />

      {backendState === "loading" ? (
        <p className="rml-empty" role="status">Loading programs from the server…</p>
      ) : null}
      {backendState === "error" ? (
        <p className="rml-empty" role="alert" style={{ color: "var(--danger, #b91c1c)" }}>
          {backendError}
        </p>
      ) : null}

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
                  {backendState === "ready"
                    ? "No listings yet. Click \"New listing\" to create one."
                    : "No listings match your filters."}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div className="rml-program-cell">
                      <div className="rml-program-name-row">
                        <span className="rml-program-name">{row.programName}</span>
                        <span className="rml-badge rml-badge--live" title="Stored in Supabase">
                          Live DB
                        </span>
                      </div>
                      <span className="rml-program-id">#{row.id}</span>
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
                    <span className="rml-deadline">{row.nextDeadlineLabel}</span>
                  </td>
                  <td className="rml-actions">
                    <Link to={`/programs/${row.id}`} className="button button-secondary rml-btn-compact">
                      Edit
                    </Link>
                    {row._isActive ? (
                      <button
                        type="button"
                        className="button button-secondary rml-btn-compact"
                        onClick={() => openArchiveModal(row)}
                      >
                        Archive
                      </button>
                    ) : null}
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

      {archiveTarget ? (
        <div
          className="rin-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rml-archive-title"
          onClick={closeArchiveModal}
        >
          <div
            className="rin-modal-panel confirm-modal-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="rml-archive-title" className="rin-modal-title">
              Archive this listing?
            </h2>
            <p className="rin-modal-sub">
              <strong>{archiveTarget.programName}</strong> will be hidden from applicants.
              Existing applications are preserved and remain visible in your inbox.
              You can re-open the listing later from Supabase.
            </p>
            {archiveError ? (
              <p className="rin-assign-error" role="alert">
                {archiveError}
              </p>
            ) : null}
            <div className="rin-modal-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={closeArchiveModal}
                disabled={archiveBusy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button"
                onClick={confirmArchive}
                disabled={archiveBusy}
              >
                {archiveBusy ? "Archiving…" : "Archive"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  listRecruiterApplications,
  patchRecruiterApplication,
  patchRecruiterApplicationDecision,
} from "../api/recruiterApi";
import PageHero from "../components/PageHero";
import {
  DEGREE_BADGE_LABELS,
  INBOX_DEADLINE_COUNTDOWN,
  INBOX_LISTING_TITLE,
  INBOX_METRICS_DEADLINE_HINT,
  INBOX_SORT_OPTIONS,
  INBOX_STATUS_LABELS,
  INBOX_STATUS_ROW_FILTERS,
} from "../data/recruiterInboxUi";
import { applyInboxFilters, getRoundOptionsForDegree, INBOX_DEGREE_FILTERS } from "../utils/inboxFilters";
import {
  RECRUITER_INBOX_BULK_ACTIONS,
  RECRUITER_INBOX_TOP_ACTIONS,
} from "../data/recruiterApplicationActions";
import { RECRUITER_EMAIL_TEMPLATE_NONE, RECRUITER_EMAIL_TEMPLATES } from "../data/recruiterEmailTemplates";
import {
  buildInboxCsv,
  downloadUtf8Csv,
  inboxExportFilename,
  resolveInboxRowsForExport,
} from "../utils/exportInboxCsv";
import { openMailtoToApplicants } from "../utils/inboxEmailActions";
import {
  buildEmailTemplateVars,
  fillBracketPlaceholders,
} from "../utils/recruiterEmailTemplateFill";

function lorTone(row) {
  if (row.lorReceived >= row.lorRequired) return "complete";
  if (row.lorReceived === 0) return "missing";
  return "partial";
}

/**
 * True when the row has no reviewer assigned. The backend serializer returns
 * `reviewerLine === "Unassigned"` (see
 * `backend/apps/accounts/recruiter_applications_list.py`) and null-safe here so
 * older rows without the field still render something sensible.
 */
function isReviewerUnassigned(row) {
  if (row.reviewer && row.reviewer.id) return false;
  const line = (row.reviewerLine || "").trim();
  return line === "" || line.toLowerCase() === "unassigned";
}

function reviewerDisplay(row) {
  if (row.reviewer && (row.reviewer.full_name || row.reviewer.email)) {
    return row.reviewer.full_name || row.reviewer.email;
  }
  const line = (row.reviewerLine || "").trim();
  return line || "Unassigned";
}

function sortRows(list, sortId) {
  const copy = [...list];
  if (sortId === "name_asc") copy.sort((a, b) => a.name.localeCompare(b.name));
  else if (sortId === "score_desc")
    copy.sort((a, b) => (b.rubricScore ?? -1) - (a.rubricScore ?? -1));
  else copy.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  return copy;
}

function scoreToneClass(score) {
  if (score == null) return "";
  if (score < 6) return "rin-score--low";
  if (score >= 8) return "rin-score--high";
  return "";
}

const MOVE_STAGE_OPTIONS = [
  { value: "submitted", label: "New (Submitted)", kind: "status" },
  { value: "under_review", label: "Under review", kind: "status" },
  { value: "admit", label: "Admit (offer)", kind: "decision" },
  { value: "waitlist", label: "Waitlist", kind: "decision" },
  { value: "reject", label: "Reject", kind: "decision" },
];

function _moveStagePatchFor(option) {
  if (option.kind === "decision") {
    return {
      bucket:
        option.value === "admit"
          ? "offer"
          : option.value === "waitlist"
            ? "waitlist"
            : "reject",
      apply: (id) => patchRecruiterApplicationDecision(id, option.value),
    };
  }
  return {
    bucket: option.value === "under_review" ? "under_review" : "submitted",
    apply: (id) => patchRecruiterApplication(id, { status: option.value }),
  };
}

export default function RecruiterInboxPage({ currentUser }) {
  const [degreeFilter, setDegreeFilter] = useState("all");
  const [roundFilter, setRoundFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [residencyFilter, setResidencyFilter] = useState("all");
  const [lorFilter, setLorFilter] = useState("all");
  const [sortId, setSortId] = useState("submitted_desc");
  const [selected, setSelected] = useState(() => new Set());
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailComposeRows, setEmailComposeRows] = useState(null);
  const [emailTemplateId, setEmailTemplateId] = useState(RECRUITER_EMAIL_TEMPLATE_NONE);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignRows, setAssignRows] = useState([]);
  const [assignEmailDraft, setAssignEmailDraft] = useState("");
  const [assignBusy, setAssignBusy] = useState(false);
  const [assignError, setAssignError] = useState("");
  const [assignResults, setAssignResults] = useState(null);
  const [stageModalOpen, setStageModalOpen] = useState(false);
  const [stageRows, setStageRows] = useState([]);
  const [stageTarget, setStageTarget] = useState("under_review");
  const [stageBusy, setStageBusy] = useState(false);
  const [stageError, setStageError] = useState("");
  const [backendRows, setBackendRows] = useState([]);
  const [backendState, setBackendState] = useState("idle");
  const [backendError, setBackendError] = useState("");

  useEffect(() => {
    setRoundFilter("all");
  }, [degreeFilter]);

  async function refreshBackendRows() {
    setBackendState("loading");
    setBackendError("");
    try {
      const data = await listRecruiterApplications();
      setBackendRows(Array.isArray(data?.applications) ? data.applications : []);
      setBackendState("ready");
    } catch (err) {
      setBackendError(err?.message || "Failed to load applications");
      setBackendState("error");
    }
  }

  useEffect(() => {
    let active = true;
    async function refresh() {
      setBackendState("loading");
      setBackendError("");
      try {
        const data = await listRecruiterApplications();
        if (!active) return;
        setBackendRows(Array.isArray(data?.applications) ? data.applications : []);
        setBackendState("ready");
      } catch (err) {
        if (!active) return;
        setBackendError(err?.message || "Failed to load applications");
        setBackendState("error");
      }
    }
    refresh();
    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  const roundOptions = useMemo(() => getRoundOptionsForDegree(degreeFilter), [degreeFilter]);

  /**
   * Every row on this page now comes from Supabase
   * (`GET /api/recruiter/applications`). We keep the variable name
   * `combinedRows` because it flows through filter/sort helpers that used to
   * accept a merged mock+backend list.
   */
  const combinedRows = backendRows;

  const filtered = useMemo(() => {
    const list = applyInboxFilters(combinedRows, {
      degreeFilter,
      roundFilter,
      statusFilter,
      residencyFilter,
      lorFilter,
      query,
    });
    return sortRows(list, sortId);
  }, [combinedRows, degreeFilter, roundFilter, statusFilter, residencyFilter, lorFilter, query, sortId]);

  const metrics = useMemo(() => {
    const awaiting = filtered.filter((r) => r.status === "under_review").length;
    const unassigned = filtered.filter(
      (r) => r.status === "under_review" && isReviewerUnassigned(r),
    ).length;
    const offers = filtered.filter((r) => r.status === "offer").length;
    const accepted = filtered.filter((r) => (r.offerLine || "").includes("Accepted")).length;
    const lorInc = filtered.filter((r) => r.lorReceived < r.lorRequired).length;
    return [
      {
        label: "Total in view",
        value: filtered.length,
        hint: `${backendRows.length} live from the server`,
      },
      { label: "Awaiting review", value: awaiting, hint: unassigned ? `${unassigned} unassigned` : "All assigned" },
      { label: "Offers sent", value: offers, hint: accepted ? `${accepted} accepted` : "None accepted yet" },
      { label: "LOR incomplete", value: lorInc, hint: "Missing or partial LORs" },
      { label: "Days to R2 deadline", value: INBOX_DEADLINE_COUNTDOWN, hint: INBOX_METRICS_DEADLINE_HINT },
    ];
  }, [filtered]);

  const emailPreview = useMemo(() => {
    if (!emailComposeRows?.length) {
      return { subject: "", body: "" };
    }
    const vars = buildEmailTemplateVars(emailComposeRows, INBOX_LISTING_TITLE, currentUser ?? null);
    const programName = vars["Program Name"];
    const orgName = vars.Organization;
    const recruiterSig = vars["Recruiter Name"];
    const defaultSubject = `Regarding your application — ${programName}`;
    const defaultBody =
      `Dear ${vars["Applicant Name"]},\n\n\n\n— ${recruiterSig}` +
      (orgName ? `\n${orgName}` : "");
    if (emailTemplateId === RECRUITER_EMAIL_TEMPLATE_NONE) {
      return { subject: defaultSubject, body: defaultBody };
    }
    const tpl = RECRUITER_EMAIL_TEMPLATES.find((t) => t.id === emailTemplateId);
    if (!tpl) {
      return { subject: defaultSubject, body: defaultBody };
    }
    return {
      subject: fillBracketPlaceholders(tpl.subject, vars),
      body: fillBracketPlaceholders(tpl.body, vars),
    };
  }, [emailComposeRows, emailTemplateId, currentUser]);

  useEffect(() => {
    if (!emailModalOpen) return;
    function onKeyDown(e) {
      if (e.key === "Escape") {
        setEmailModalOpen(false);
        setEmailComposeRows(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [emailModalOpen]);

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
      n === 0
        ? "Select at least one application."
        : `${action}: ${n} selected — this bulk action is not wired to the backend yet.`,
    );
  }

  function handleInboxTopAction(actionId) {
    switch (actionId) {
      case "export_csv":
        exportInboxCsvDownload();
        break;
      case "email_selected":
        openEmailComposeModal();
        break;
      case "assign_reviewers":
        openAssignReviewerModal();
        break;
      default:
        break;
    }
  }

  function handleInboxBulkAction(actionId) {
    if (actionId === "clear_selection") {
      setSelected(new Set());
      return;
    }
    const def = RECRUITER_INBOX_BULK_ACTIONS.find((a) => a.id === actionId);
    const label = def?.label ?? actionId;
    switch (actionId) {
      case "assign_reviewers":
        openAssignReviewerModal();
        break;
      case "move_stage":
        openMoveStageModal();
        break;
      case "send_email":
        openEmailComposeModal();
        break;
      case "export":
        exportInboxCsvDownload();
        break;
      default:
        break;
    }
  }

  function exportInboxCsvDownload() {
    const rows = resolveInboxRowsForExport(filtered, selected, combinedRows);
    if (rows.length === 0) {
      window.alert("No applications to export.");
      return;
    }
    const csv = buildInboxCsv(rows);
    downloadUtf8Csv(inboxExportFilename(), csv);
  }

  function openEmailComposeModal() {
    if (selected.size === 0) {
      window.alert("Select at least one application.");
      return;
    }
    const rows = resolveInboxRowsForExport(filtered, selected, combinedRows);
    setEmailComposeRows(rows);
    setEmailTemplateId(RECRUITER_EMAIL_TEMPLATE_NONE);
    setEmailModalOpen(true);
  }

  function closeEmailComposeModal() {
    setEmailModalOpen(false);
    setEmailComposeRows(null);
  }

  function openAssignReviewerModal() {
    if (selected.size === 0) {
      window.alert("Select at least one application.");
      return;
    }
    const rows = resolveInboxRowsForExport(filtered, selected, combinedRows).filter(
      (r) => r.backendApplicationId,
    );
    if (rows.length === 0) {
      window.alert("Selected rows have no backend ID — refresh and retry.");
      return;
    }
    setAssignRows(rows);
    setAssignEmailDraft("");
    setAssignError("");
    setAssignResults(null);
    setAssignModalOpen(true);
  }

  function closeAssignReviewerModal() {
    if (assignBusy) return;
    setAssignModalOpen(false);
    setAssignRows([]);
    setAssignEmailDraft("");
    setAssignError("");
    setAssignResults(null);
  }

  function openMoveStageModal() {
    if (selected.size === 0) {
      window.alert("Select at least one application.");
      return;
    }
    const rows = resolveInboxRowsForExport(filtered, selected, combinedRows).filter(
      (r) => r.backendApplicationId,
    );
    if (rows.length === 0) {
      window.alert("Selected rows have no backend ID — refresh and retry.");
      return;
    }
    setStageRows(rows);
    setStageTarget("under_review");
    setStageError("");
    setStageModalOpen(true);
  }

  function closeMoveStageModal() {
    if (stageBusy) return;
    setStageModalOpen(false);
    setStageRows([]);
    setStageError("");
  }

  async function submitMoveStage() {
    if (stageBusy || stageRows.length === 0) return;
    const option = MOVE_STAGE_OPTIONS.find((o) => o.value === stageTarget);
    if (!option) {
      setStageError("Pick a valid stage.");
      return;
    }
    const { bucket, apply } = _moveStagePatchFor(option);
    setStageBusy(true);
    setStageError("");
    const snapshot = backendRows;
    const targetIds = new Set(stageRows.map((r) => r.id));
    setBackendRows((prev) =>
      prev.map((row) => (targetIds.has(row.id) ? { ...row, status: bucket } : row)),
    );
    const settled = await Promise.allSettled(stageRows.map((r) => apply(r.backendApplicationId)));
    const failures = settled.filter((s) => s.status === "rejected");
    setStageBusy(false);
    if (failures.length === 0) {
      setStageModalOpen(false);
      setStageRows([]);
      setSelected(new Set());
      return;
    }
    setBackendRows(snapshot);
    setStageError(
      failures.length === settled.length
        ? failures[0].reason?.message || "Move stage failed."
        : `${failures.length} of ${settled.length} updates failed.`,
    );
  }

  async function submitAssignReviewerFromModal({ clear = false } = {}) {
    if (assignBusy) return;
    const email = assignEmailDraft.trim();
    if (!clear && !email) {
      setAssignError("Enter a reviewer email, or use Clear reviewer.");
      return;
    }
    if (assignRows.length === 0) return;

    setAssignBusy(true);
    setAssignError("");
    const patch = clear ? { reviewer_user_id: null } : { reviewer_email: email };
    const settled = await Promise.allSettled(
      assignRows.map((r) => patchRecruiterApplication(r.backendApplicationId, patch)),
    );
    const results = settled.map((s, idx) => ({
      row: assignRows[idx],
      ok: s.status === "fulfilled",
      value: s.status === "fulfilled" ? s.value : null,
      error:
        s.status === "rejected"
          ? s.reason?.message || String(s.reason || "Request failed")
          : null,
    }));
    setAssignResults(results);
    setAssignBusy(false);

    const successPatches = new Map();
    for (const r of results) {
      if (!r.ok) continue;
      const updated = r.value?.application || r.value;
      if (updated && r.row?.id != null) {
        successPatches.set(r.row.id, updated);
      }
    }
    if (successPatches.size > 0) {
      setBackendRows((prev) =>
        prev.map((row) => {
          const updated = successPatches.get(row.id);
          return updated ? { ...row, ...updated } : row;
        }),
      );
    }
    if (results.every((r) => r.ok)) {
      setSelected(new Set());
    }
  }

  const reviewerEmailSuggestions = useMemo(() => {
    const set = new Set();
    combinedRows.forEach((r) => {
      const em = r.reviewer?.email?.trim();
      if (em) set.add(em);
    });
    return Array.from(set).sort();
  }, [combinedRows]);

  useEffect(() => {
    if (!assignModalOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === "Escape") closeAssignReviewerModal();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [assignModalOpen, assignBusy]);

  function confirmSendEmailFromModal() {
    if (!emailComposeRows?.length) return;
    openMailtoToApplicants(emailComposeRows, {
      listingTitle: INBOX_LISTING_TITLE,
      subject: emailPreview.subject,
      body: emailPreview.body,
    });
    closeEmailComposeModal();
  }

  return (
    <>
      <PageHero eyebrow="Recruiter" title="Applications" summary="All programs · All rounds" />

      <div className="rin-page-actions">
        {RECRUITER_INBOX_TOP_ACTIONS.map((a) => (
          <button
            key={a.id}
            type="button"
            className={a.buttonClassName}
            disabled={a.disabledWhenNoSelection && selected.size === 0}
            onClick={() => handleInboxTopAction(a.id)}
          >
            {a.label}
          </button>
        ))}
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

      <div className="rin-toolbar rin-toolbar--stack">
        <div className="rin-pill-row" role="group" aria-label="Degree type">
          {INBOX_DEGREE_FILTERS.map((o) => (
            <button
              key={o.id}
              type="button"
              className={`rin-pill ${degreeFilter === o.id ? "rin-pill--active" : ""}`}
              onClick={() => setDegreeFilter(o.id)}
            >
              {o.label}
            </button>
          ))}
        </div>

        {degreeFilter !== "phd" ? (
          <div className="rin-round-row">
            <div className="rin-pill-row" role="group" aria-label="Round">
              {roundOptions.map((o) => (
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
            {degreeFilter === "all" ? (
              <p className="rin-round-caption">Showing broad groupings across degree types.</p>
            ) : null}
          </div>
        ) : null}

        <div className="rin-pill-row" role="group" aria-label="Application status">
          {INBOX_STATUS_ROW_FILTERS.map((o) => (
            <button
              key={o.id}
              type="button"
              className={`rin-pill ${statusFilter === o.id ? "rin-pill--active" : ""}`}
              onClick={() => setStatusFilter(o.id)}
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

        <div className="rin-toolbar rin-toolbar--kanban">
          <label className="rin-search rin-search--wide">
            <input
              type="search"
              className="rin-search-input"
              aria-label="Search by name, country, or prior institution"
              placeholder="Search name, ID, school…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>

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
      </div>

      {selected.size > 0 && (
        <div className="rin-bulk-bar" role="region" aria-label="Bulk actions">
          <span className="rin-bulk-count">{selected.size} selected</span>
          <div className="rin-bulk-actions">
            {RECRUITER_INBOX_BULK_ACTIONS.map((a) =>
              a.variant === "link" ? (
                <button key={a.id} type="button" className="button-link" onClick={() => handleInboxBulkAction(a.id)}>
                  {a.label}
                </button>
              ) : (
                <button
                  key={a.id}
                  type="button"
                  className={a.buttonClassName}
                  onClick={() => handleInboxBulkAction(a.id)}
                >
                  {a.label}
                </button>
              ),
            )}
          </div>
        </div>
      )}

      <div className="rin-table-wrap" role="region" aria-label="Applications list">
        <table className="rin-table rin-table-application">
          <thead>
            <tr>
              <th scope="col" className="rin-table-check">
                <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all visible" />
              </th>
              <th scope="col">Applicant</th>
              <th scope="col">Degree</th>
              <th scope="col">School</th>
              <th scope="col">GPA</th>
              <th scope="col">Score</th>
              <th scope="col">Round</th>
              <th scope="col">Type</th>
              <th scope="col">LOR</th>
              <th scope="col">Reviewer</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={11} className="rin-table-empty">
                  No applications match your filters.
                </td>
              </tr>
            ) : (
              filtered.map((row) => (
                <tr key={row.id} className={selected.has(row.id) ? "rin-table-row--selected" : undefined}>
                  <td className="rin-table-check">
                    <input
                      type="checkbox"
                      checked={selected.has(row.id)}
                      onChange={() => toggleOne(row.id)}
                      aria-label={`Select ${row.name}`}
                    />
                  </td>
                  <td>
                    <div className="rin-app-cell">
                      <Link to={`/inbox/${row.id}`} className="rin-app-name">
                        {row.name}
                      </Link>
                      <span className="rin-app-id">{row.id}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`rin-deg-badge rin-deg-badge--${row.degree}`}>{DEGREE_BADGE_LABELS[row.degree]}</span>
                  </td>
                  <td>{row.priorSchool}</td>
                  <td>{row.gpa}</td>
                  <td className={`rin-score-cell ${scoreToneClass(row.rubricScore)}`}>
                    {row.rubricScore != null ? row.rubricScore.toFixed(1) : "—"}
                  </td>
                  <td>
                    {row.degree === "phd" ? (
                      <span className="rin-round-dash">—</span>
                    ) : (
                      <span className={`rin-round-badge rin-round-badge--${row.roundBadgeVariant}`}>{row.roundLabel}</span>
                    )}
                  </td>
                  <td>
                    <span className={`rin-type-badge rin-type-badge--${row.residency}`}>
                      {row.residency === "intl" ? "Intl" : "Dom"}
                    </span>
                  </td>
                  <td>
                    <span className={`rin-table-lor rin-table-lor--${lorTone(row)}`}>
                      {row.lorReceived}/{row.lorRequired}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`rin-reviewer-cell ${
                        isReviewerUnassigned(row) ? "rin-reviewer-cell--unassigned" : ""
                      }`}
                      title={row.reviewer?.email || ""}
                    >
                      {reviewerDisplay(row)}
                    </span>
                  </td>
                  <td>
                    <span className={`rin-status-badge rin-status-badge--${row.status}`}>
                      {INBOX_STATUS_LABELS[row.status] ?? row.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="rin-footnote">
        Showing {filtered.length} of {combinedRows.length} applications.
        {backendState === "loading" ? " Loading…" : ""}
        {backendState === "error" ? ` Load failed: ${backendError}` : ""}
        {" "}PhD rows have no round. Export CSV and email use the current filters.
      </p>

      {emailModalOpen && emailComposeRows && (
        <div
          className="rin-modal-overlay"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeEmailComposeModal();
          }}
        >
          <div
            className="rin-modal-panel confirm-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rin-email-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="rin-email-modal-title" className="rin-modal-title">
              Send email
            </h2>
            <p className="rin-modal-sub">
              {emailComposeRows.length} recipient(s) will be added in <strong>BCC</strong> (demo addresses). Choose a
              template, review the preview, then open your mail app.
            </p>

            <div className="rin-email-modal-fields">
              <label className="rin-email-modal-field">
                <span>Template</span>
                <select
                  value={emailTemplateId}
                  onChange={(e) => setEmailTemplateId(e.target.value)}
                  aria-label="Email template"
                >
                  <option value={RECRUITER_EMAIL_TEMPLATE_NONE}>Default (short message)</option>
                  {RECRUITER_EMAIL_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <p className="rin-email-modal-hint">
              Placeholders are filled from this listing and your profile. Multiple recipients use “applicant” in the
              greeting; use mail merge for per-name personalization.
            </p>

            <label className="rin-modal-preview-label" htmlFor="rin-email-subject-preview">
              Subject
            </label>
            <input
              id="rin-email-subject-preview"
              className="rin-modal-subject-input"
              readOnly
              value={emailPreview.subject}
            />

            <label className="rin-modal-preview-label" htmlFor="rin-email-body-preview">
              Body preview
            </label>
            <textarea
              id="rin-email-body-preview"
              className="rin-modal-body-preview"
              readOnly
              rows={14}
              value={emailPreview.body}
            />

            <div className="rin-modal-actions">
              <button type="button" className="button button-secondary" onClick={closeEmailComposeModal}>
                Cancel
              </button>
              <button type="button" className="button" onClick={confirmSendEmailFromModal}>
                Open in mail app
              </button>
            </div>
          </div>
        </div>
      )}

      {assignModalOpen && (
        <div
          className="rin-modal-overlay"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAssignReviewerModal();
          }}
        >
          <div
            className="rin-modal-panel confirm-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rin-assign-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="rin-assign-modal-title" className="rin-modal-title">
              Assign reviewer
            </h2>
            <p className="rin-modal-sub">
              {assignRows.length} application(s) will be updated. The reviewer must already have
              an active account — invite them via <em>Settings → Team</em> first if needed.
            </p>

            <ul className="rin-assign-rowlist" aria-label="Applications to update">
              {assignRows.map((r) => (
                <li key={r.id}>
                  <strong>{r.name}</strong>
                  <span className="rin-assign-rowlist-sub">
                    {r.program || "—"}
                    {r.reviewer?.email ? ` · currently: ${r.reviewer.email}` : " · currently: Unassigned"}
                  </span>
                </li>
              ))}
            </ul>

            <label className="rin-email-modal-field">
              <span>Reviewer email</span>
              <input
                type="email"
                list="rin-reviewer-email-suggestions"
                placeholder="reviewer@example.com"
                value={assignEmailDraft}
                onChange={(e) => setAssignEmailDraft(e.target.value)}
                disabled={assignBusy}
                autoFocus
              />
              <datalist id="rin-reviewer-email-suggestions">
                {reviewerEmailSuggestions.map((em) => (
                  <option key={em} value={em} />
                ))}
              </datalist>
            </label>

            {assignError ? <p className="rin-assign-error">{assignError}</p> : null}

            {assignResults ? (
              <ul className="rin-assign-results" aria-label="Assignment results">
                {assignResults.map((res) => (
                  <li
                    key={res.row.id}
                    className={res.ok ? "rin-assign-result--ok" : "rin-assign-result--err"}
                  >
                    <strong>{res.row.name}</strong>
                    {" — "}
                    {res.ok ? "updated" : `failed: ${res.error}`}
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="rin-modal-actions rin-modal-actions--split">
              <button
                type="button"
                className="rin-modal-action-link"
                onClick={() => submitAssignReviewerFromModal({ clear: true })}
                disabled={assignBusy}
                title="Remove the reviewer from all selected applications"
              >
                {assignBusy ? "Working…" : "Clear reviewer"}
              </button>
              <div className="rin-modal-actions-primary">
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={closeAssignReviewerModal}
                  disabled={assignBusy}
                >
                  {assignResults && assignResults.every((r) => r.ok) ? "Close" : "Cancel"}
                </button>
                <button
                  type="button"
                  className="button"
                  onClick={() => submitAssignReviewerFromModal()}
                  disabled={assignBusy || !assignEmailDraft.trim()}
                >
                  {assignBusy ? "Assigning…" : "Assign"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {stageModalOpen && (
        <div
          className="rin-modal-overlay"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeMoveStageModal();
          }}
        >
          <div
            className="rin-modal-panel confirm-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rin-stage-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="rin-stage-modal-title" className="rin-modal-title">
              Move stage
            </h2>
            <p className="rin-modal-sub">
              {stageRows.length} application(s) will be moved to the selected stage.
            </p>

            <ul className="rin-assign-rowlist" aria-label="Applications to move">
              {stageRows.map((r) => (
                <li key={r.id}>
                  <strong>{r.name}</strong>
                  <span className="rin-assign-rowlist-sub">
                    {r.program || "—"}
                    {r.status ? ` · currently: ${INBOX_STATUS_LABELS[r.status] ?? r.status}` : ""}
                  </span>
                </li>
              ))}
            </ul>

            <label className="rin-email-modal-field">
              <span>New stage</span>
              <select
                value={stageTarget}
                onChange={(e) => setStageTarget(e.target.value)}
                disabled={stageBusy}
              >
                {MOVE_STAGE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>

            {stageError ? <p className="rin-assign-error">{stageError}</p> : null}

            <div className="rin-modal-actions rin-modal-actions--end">
              <button
                type="button"
                className="button button-secondary"
                onClick={closeMoveStageModal}
                disabled={stageBusy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button"
                onClick={submitMoveStage}
                disabled={stageBusy}
              >
                {stageBusy ? "Moving…" : "Move stage"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

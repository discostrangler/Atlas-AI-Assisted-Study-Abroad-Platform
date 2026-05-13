import { useEffect, useState, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import PageHero from "../components/PageHero";
import ConfirmModal from "../components/ConfirmModal";
import RenameModal from "../components/RenameModal";
import ApplicationSearchPicker from "../components/ApplicationSearchPicker";
import { IconShortlist, IconApplications, IconTimeline, IconDocuments } from "../components/SidebarIcons";
import { fetchJson, fetchForm } from "../api/httpClient";

function fetchFormData(path, formData, method = "POST") {
  return fetchForm(path, { method, body: formData });
}


export default function ApplicationsPage({
  shortlistedPrograms = [],
  availableToAdd = [],
  onToggleShortlist,
} = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab") || "shortlist";
  const appParam = searchParams.get("app");

  const [appData, setAppData] = useState(null);
  const [timelineData, setTimelineData] = useState(null);
  const [docsData, setDocsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmModal, setConfirmModal] = useState({ open: false, message: "", onConfirm: null });
  const [renameModal, setRenameModal] = useState({ open: false, docId: null, versionId: null, currentName: "" });
  const [appSearch, setAppSearch] = useState("");
  const [docSearch, setDocSearch] = useState("");
  const [uploadFileName, setUploadFileName] = useState("");
  const [addVersionFileNames, setAddVersionFileNames] = useState({});
  const fileInputRef = useRef(null);

  const activeTab = ["shortlist", "applications", "timeline", "documents"].includes(tabParam)
    ? tabParam
    : "shortlist";

  async function loadApps() {
    try {
      const d = await fetchJson("/api/applications/overview");
      setAppData(d);
    } catch (e) {
      setError(e.message);
    }
  }

  async function loadTimeline() {
    try {
      const url = appParam ? `/api/timeline/overview?app=${appParam}` : "/api/timeline/overview";
      const d = await fetchJson(url);
      setTimelineData(d);
    } catch (e) {
      setError(e.message);
    }
  }

  async function loadDocs() {
    if (!appParam) {
      setDocsData(null);
      return;
    }
    try {
      const d = await fetchJson(`/api/applications/${appParam}/documents`);
      setDocsData(d);
    } catch (e) {
      setError(e.message);
    }
  }

  function goTab(tab, app = null) {
    const p = new URLSearchParams(searchParams);
    p.set("tab", tab);
    if (app) p.set("app", String(app));
    else p.delete("app");
    setSearchParams(p);
  }

  useEffect(() => {
    setLoading(true);
    setError("");
    Promise.all([
      loadApps(),
      activeTab === "timeline" ? loadTimeline() : Promise.resolve(),
      activeTab === "documents" && appParam ? loadDocs() : Promise.resolve(),
    ]).finally(() => setLoading(false));
  }, [activeTab, appParam]);

  async function handleAddShortlist(programId) {
    const snapshot = appData;
    setAppData((prev) => {
      if (!prev) return prev;
      const moved = (prev.available_to_add || []).find((p) => p.id === programId);
      if (!moved) return prev;
      return {
        ...prev,
        shortlisted: [...(prev.shortlisted || []), moved],
        available_to_add: (prev.available_to_add || []).filter((p) => p.id !== programId),
      };
    });
    try {
      await fetchJson("/api/shortlist", { method: "POST", body: JSON.stringify({ program_id: programId }) });
    } catch (e) {
      setAppData(snapshot);
      alert(e.message);
    }
  }

  function handleRemoveShortlist(programId) {
    setConfirmModal({
      open: true,
      message: "Remove from shortlist?",
      onConfirm: async () => {
        setConfirmModal((m) => ({ ...m, open: false }));
        const snapshot = appData;
        setAppData((prev) => {
          if (!prev) return prev;
          const moved = (prev.shortlisted || []).find((p) => p.id === programId);
          return {
            ...prev,
            shortlisted: (prev.shortlisted || []).filter((p) => p.id !== programId),
            available_to_add: moved ? [...(prev.available_to_add || []), moved] : prev.available_to_add,
          };
        });
        try {
          await fetchJson(`/api/shortlist/${programId}`, { method: "DELETE" });
        } catch (e) {
          setAppData(snapshot);
          alert(e.message);
        }
      },
    });
  }

  async function handleStartApplication(programOrId) {
    try {
      const body =
        typeof programOrId === "object" && programOrId !== null
          ? {
              program: {
                name: programOrId.name || programOrId.program,
                university: programOrId.university,
                country: programOrId.country || "",
              },
            }
          : { program_id: programOrId };
      await fetchJson("/api/applications", { method: "POST", body: JSON.stringify(body) });
      loadApps();
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleStatusChange(appId, status) {
    const snapshot = appData;
    setAppData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        applications: (prev.applications || []).map((a) => (a.id === appId ? { ...a, status } : a)),
      };
    });
    try {
      await fetchJson(`/api/applications/${appId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
    } catch (e) {
      setAppData(snapshot);
      alert(e.message);
    }
  }

  async function handleTaskToggle(taskId) {
    try {
      const res = await fetchJson(`/api/tasks/${taskId}/toggle`, { method: "POST" });
      setTimelineData((prev) => {
        if (!prev?.selected_application) return prev;
        const milestones = prev.selected_application.milestones.map((m) => ({
          ...m,
          tasks: m.tasks.map((t) => (t.id === taskId ? { ...t, completed: res.completed } : t)),
          status: res.milestone_id === m.id ? res.milestone_status : m.status,
        }));
        return {
          ...prev,
          selected_application: { ...prev.selected_application, milestones },
        };
      });
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!appParam) return;
    const fd = new FormData(e.target);
    fd.set("doc_type", fd.get("doc_type") || "other");
    try {
      await fetchFormData(`/api/applications/${appParam}/documents/upload`, fd);
      e.target.reset();
      setUploadFileName("");
      loadDocs();
    } catch (e) {
      alert(e.message);
    }
  }

  function handleUnmapDocument(mappingId) {
    if (!appParam) return;
    setConfirmModal({
      open: true,
      message: "Remove this document from this application?",
      onConfirm: async () => {
        setConfirmModal((m) => ({ ...m, open: false }));
        const snapshot = docsData;
        setDocsData((prev) =>
          prev ? { ...prev, documents: (prev.documents || []).filter((d) => d.mapping_id !== mappingId) } : prev,
        );
        try {
          await fetchJson(`/api/applications/${appParam}/documents/${mappingId}`, { method: "DELETE" });
        } catch (e) {
          setDocsData(snapshot);
          alert(e.message);
        }
      },
    });
  }

  function handleDeleteVersion(docId, versionId, versionsCount) {
    if (versionsCount <= 1) {
      alert("Cannot delete the last version.");
      return;
    }
    setConfirmModal({
      open: true,
      message: "Delete this version?",
      onConfirm: async () => {
        setConfirmModal((m) => ({ ...m, open: false }));
        const snapshot = docsData;
        setDocsData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            documents: (prev.documents || []).map((d) =>
              d.id === docId ? { ...d, versions: (d.versions || []).filter((v) => v.id !== versionId) } : d,
            ),
          };
        });
        try {
          await fetchJson(`/api/documents/${docId}/versions/${versionId}`, { method: "DELETE" });
        } catch (e) {
          setDocsData(snapshot);
          alert(e.message);
        }
      },
    });
  }

  async function handleAddVersion(e, docId) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await fetchFormData(`/api/documents/${docId}/versions`, fd);
      e.target.reset();
      setAddVersionFileNames((prev) => ({ ...prev, [docId]: "" }));
      loadDocs();
    } catch (e) {
      alert(e.message);
    }
  }

  function openRenameModal(docId, versionId, currentName) {
    setRenameModal({ open: true, docId, versionId, currentName: currentName || "" });
  }

  async function handleRenameConfirm(newName) {
    const { docId, versionId, currentName } = renameModal;
    setRenameModal((m) => ({ ...m, open: false }));
    if (newName === currentName) return;
    const snapshot = docsData;
    setDocsData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        documents: (prev.documents || []).map((d) =>
          d.id === docId
            ? { ...d, versions: (d.versions || []).map((v) => (v.id === versionId ? { ...v, file_name: newName } : v)) }
            : d,
        ),
      };
    });
    try {
      await fetchJson(`/api/documents/${docId}/versions/${versionId}`, {
        method: "PATCH",
        body: JSON.stringify({ file_name: newName }),
      });
    } catch (e) {
      setDocsData(snapshot);
      alert(e.message);
    }
  }


  if (loading && !appData) return <div className="page-content">Loading…</div>;
  if (error) return <div className="page-content">Error: {error}</div>;

  const apiShortlisted = appData?.shortlisted ?? [];
  const apiAvailableToAdd = appData?.available_to_add ?? [];
  const applications = appData?.applications ?? [];

  const useShortlistFromProps = Boolean(onToggleShortlist);
  const shortlisted = useShortlistFromProps ? shortlistedPrograms : apiShortlisted;
  const available_to_add = useShortlistFromProps ? availableToAdd : apiAvailableToAdd;
  const { applications: timelineApps = [], selected_application } = timelineData || {};

  function deadlineTone(daysRemaining) {
    if (daysRemaining == null) return "upcoming";
    if (daysRemaining < 3) return "overdue"; // red when < 3 days left (or overdue)
    return "upcoming";
  }

  const statusLabels = {
    not_started: "Not started",
    in_progress: "In progress",
    submitted: "Submitted",
    decision: "Decision",
    pending: "Pending",
    completed: "Completed",
  };
  function formatStatus(s) {
    return statusLabels[s] ?? (s || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function formatDecisionOutcome(outcome) {
    if (!outcome) return "";
    const map = { admit: "Admitted", waitlist: "Waitlisted", reject: "Not admitted" };
    return map[outcome] ?? outcome;
  }

  function filterBySearch(items, getText) {
    if (!appSearch?.trim()) return items;
    const q = appSearch.toLowerCase().trim();
    return items.filter((item) => getText(item).toLowerCase().includes(q));
  }

  const filteredApplications = filterBySearch(applications, (a) =>
    [a.program?.name, a.program?.university, a.program?.country].filter(Boolean).join(" ")
  );
  const filteredTimelineApps = filterBySearch(timelineApps, (a) =>
    [a.program?.name, a.program?.university, a.program?.country].filter(Boolean).join(" ")
  );
  const filteredShortlisted = filterBySearch(shortlisted, (p) =>
    [p.name || p.program, p.university, p.country].filter(Boolean).join(" ")
  );

  function getApplicationForShortlistItem(p) {
    const pName = p.name || p.program;
    return applications.find(
      (a) =>
        (a.program?.name === pName || a.program?.name === p.program) &&
        a.program?.university === p.university
    ) ?? null;
  }

  function filterDocumentsBySearch(docs, q) {
    if (!q?.trim()) return docs;
    const lower = q.toLowerCase().trim();
    return docs.filter((d) => {
      const typeStr = [d.doc_type, d.label, d.requirement_type].filter(Boolean).join(" ").toLowerCase();
      const fileStr = (d.versions || []).map((v) => v.file_name || "").join(" ").toLowerCase();
      return typeStr.includes(lower) || fileStr.includes(lower);
    });
  }

  const { application: docsApp, documents = [] } = docsData || {};
  const filteredDocuments = filterDocumentsBySearch(documents, docSearch);

  return (
    <>
      <ConfirmModal
        open={confirmModal.open}
        message={confirmModal.message}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal((m) => ({ ...m, open: false }))}
      />
      <RenameModal
        open={renameModal.open}
        title="Rename file"
        defaultValue={renameModal.currentName}
        onConfirm={handleRenameConfirm}
        onCancel={() => setRenameModal((m) => ({ ...m, open: false }))}
      />
      <PageHero
        eyebrow="Track Application"
        title="Application workflow and status tracking"
        summary="Manage your shortlist, applications, timeline, and documents."
      />

      <div className="applications-split">
        <aside className="applications-sidebar">
          <nav className="applications-sidebar-nav" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "shortlist"}
              className={`applications-sidebar-tab ${activeTab === "shortlist" ? "active" : ""}`}
              onClick={() => goTab("shortlist")}
            >
              <span className="applications-sidebar-tab-icon"><IconShortlist /></span>
              <span className="applications-sidebar-tab-label">Shortlist</span>
              <span className="applications-sidebar-tab-count">{shortlisted.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "applications"}
              className={`applications-sidebar-tab ${activeTab === "applications" ? "active" : ""}`}
              onClick={() => goTab("applications")}
            >
              <span className="applications-sidebar-tab-icon"><IconApplications /></span>
              <span className="applications-sidebar-tab-label">Applications</span>
              <span className="applications-sidebar-tab-count">{applications.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "timeline"}
              className={`applications-sidebar-tab ${activeTab === "timeline" ? "active" : ""}`}
              onClick={() => goTab("timeline")}
            >
              <span className="applications-sidebar-tab-icon"><IconTimeline /></span>
              <span className="applications-sidebar-tab-label">Timeline</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "documents"}
              className={`applications-sidebar-tab ${activeTab === "documents" ? "active" : ""}`}
              onClick={() => goTab("documents")}
            >
              <span className="applications-sidebar-tab-icon"><IconDocuments /></span>
              <span className="applications-sidebar-tab-label">Documents</span>
            </button>
          </nav>
        </aside>

        <section className="applications-main">
        {activeTab === "shortlist" && (
          <div>
            <div className="applications-section-header applications-title-row">
              <p className="applications-section-title">
                {available_to_add.length > 0
                  ? "Programs not yet started"
                  : <>All in shortlist. <Link to="/discovery">Browse Discovery</Link> to add more.</>}
              </p>
              <div className="applications-title-row-right">
                <input
                  type="search"
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder="Search by program, university, country…"
                  className="applications-search-input applications-search-inline"
                  aria-label="Search programs"
                />
                {available_to_add.length > 0 && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const id = e.target.program_id?.value;
                      if (!id) return;
                      if (useShortlistFromProps && onToggleShortlist) {
                        onToggleShortlist(id);
                        e.target.reset();
                      } else {
                        handleAddShortlist(typeof id === "string" && /^\d+$/.test(id) ? parseInt(id, 10) : id);
                      }
                    }}
                    className="applications-add-form"
                  >
                    <select name="program_id" required className="applications-select-has-arrow">
                      <option value="">Add program…</option>
                      {available_to_add.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name || p.program} — {p.university}
                        </option>
                      ))}
                    </select>
                    <button type="submit" className="button">
                      Add
                    </button>
                  </form>
                )}
              </div>
            </div>
            <div className="applications-card-list">
              {filteredShortlisted.length === 0 ? (
                <p className="applications-empty">
                  {shortlisted.length === 0
                    ? (available_to_add.length > 0
                      ? "No programs in shortlist yet. Add one above or browse Discovery."
                      : "All programs in shortlist. Browse Discovery to add more.")
                    : "No programs match your search."}
                </p>
              ) : (
                filteredShortlisted.map((p) => {
                  const existingApp = getApplicationForShortlistItem(p);
                  return (
                    <article
                      key={p.id}
                      className={`applications-card${existingApp ? " applications-card--started" : ""}`}
                    >
                      <div className="applications-card-main">
                        <div className="applications-card-title-row">
                          <h3 className="applications-card-title">{p.name || p.program}</h3>
                          {existingApp && (
                            <span className="pill pill-application-started" title="Application has been started">
                              Application started
                            </span>
                          )}
                        </div>
                        <p className="applications-card-sub">
                          {p.university}
                          {p.country ? ` · ${p.country}` : ""}
                        </p>
                      </div>
                      <div className="applications-card-actions">
                        {existingApp ? (
                          <Link
                            to={`/applications/${existingApp.id}`}
                            className="button"
                          >
                            View Application
                          </Link>
                        ) : (
                          <button
                            type="button"
                            className="button"
                            onClick={() => handleStartApplication(useShortlistFromProps ? p : p.id)}
                          >
                            Start Application
                          </button>
                        )}
                        <button
                          type="button"
                          className="button button-secondary"
                          onClick={() =>
                            useShortlistFromProps && onToggleShortlist ? onToggleShortlist(p.id) : handleRemoveShortlist(p.id)
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}

        {activeTab === "applications" && (
          <div>
            <div className="applications-title-row">
              <p className="applications-section-title">Your applications</p>
              <input
                type="search"
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
                placeholder="Search by program, university, country…"
                className="applications-search-input applications-search-inline"
                aria-label="Search applications"
              />
            </div>
            <div className="applications-card-list">
              {filteredApplications.length === 0 ? (
                <p className="applications-empty">
                  {applications.length === 0 ? "No applications yet. Start one from the shortlist." : "No applications match your search."}
                </p>
              ) : (
                filteredApplications.map((app) => (
                  <article key={app.id} className="applications-card">
                    <div className="applications-card-main">
                      <h3 className="applications-card-title">
                        <Link to={`/applications/${app.id}`} className="applications-card-link">
                          {app.program.name}
                        </Link>
                      </h3>
                      <p className="applications-card-sub">
                        {app.program.university}
                        {app.program.country ? ` · ${app.program.country}` : ""}
                      </p>
                      <div className="applications-card-meta">
                        <select
                          value={app.status}
                          onChange={(e) => handleStatusChange(app.id, e.target.value)}
                          className="applications-select applications-select-has-arrow"
                          style={{ maxWidth: 160 }}
                        >
                          <option value="not_started">Not started</option>
                          <option value="in_progress">In progress</option>
                          <option value="submitted">Submitted</option>
                          <option value="decision">Decision</option>
                        </select>
                        <span className="pill pill-status" data-status={app.status}>{formatStatus(app.status)}</span>
                        {app.decision_outcome ? (
                          <span className="pill pill-status pill-outcome" data-outcome={app.decision_outcome}>
                            {formatDecisionOutcome(app.decision_outcome)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="applications-card-actions">
                      <button type="button" className="button" onClick={() => goTab("timeline", app.id)}>
                        Timeline
                      </button>
                      <button type="button" className="button button-secondary" onClick={() => goTab("documents", app.id)}>
                        Documents
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === "timeline" && (
          <div>
            {loading && !timelineData ? (
              <p className="applications-empty">Loading…</p>
            ) : selected_application ? (
              <>
                <div className="timeline-header">
                  <Link to="/applications?tab=timeline" className="nav-back-link nav-back-link-corner">
                    ← Back to Timeline list
                  </Link>
                  <div className="timeline-header-main">
                    <h2 className="timeline-header-title">
                      {selected_application.program.name}
                    </h2>
                    <p className="timeline-header-sub">
                      {selected_application.program.university}
                      {selected_application.program.country ? ` · ${selected_application.program.country}` : ""}
                    </p>
                    <div className="timeline-progress">
                      {(() => {
                        const ms = selected_application.milestones || [];
                        const done = ms.filter((m) => m.status === "completed").length;
                        return (
                          <span className="timeline-progress-text">
                            {done} of {ms.length} milestones completed
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                  <div className="timeline-header-actions">
                    <div className="timeline-switcher-wrap">
                      <p className="timeline-switcher-desc">Switch application to view its timeline. Type to search when you have many.</p>
                      <ApplicationSearchPicker
                        apps={timelineApps}
                        value={selected_application.id}
                        onChange={(id) => goTab("timeline", id)}
                        placeholder="Type to search application…"
                        includeDdl
                        aria-label="Switch application"
                      />
                    </div>
                  </div>
                </div>
                <div className="applications-timeline">
                  {selected_application.milestones?.map((m, idx) => (
                    <div
                      key={m.id}
                      className={`applications-milestone applications-milestone-${idx + 1} ${m.status === "completed" ? "completed" : ""}`}
                    >
                      <div className="applications-milestone-header">
                        <span className="applications-milestone-step">{idx + 1}</span>
                        <span className="applications-milestone-name">{m.name}</span>
                        <span className="pill-status" data-status={m.status}>{formatStatus(m.status)}</span>
                      </div>
                      <div>
                        {m.tasks?.map((t) => (
                          <label key={t.id} className={`applications-task ${t.completed ? "done" : ""}`}>
                            <input
                              type="checkbox"
                              checked={t.completed}
                              onChange={() => handleTaskToggle(t.id)}
                            />
                            <span>{t.name}</span>
                            {t.due_date_display && (
                              <span
                                className="pill pill-deadline-date"
                                data-tone={deadlineTone(t.days_remaining)}
                                style={{ marginLeft: "0.5rem", fontSize: "0.8rem" }}
                                title={t.days_remaining != null ? `DDL: ${t.due_date_display} (${t.days_remaining < 0 ? "overdue" : `${t.days_remaining} days left`})` : t.due_date_display}
                              >
                                DDL {t.due_date_display}
                              </span>
                            )}
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="applications-title-row">
                  <p className="applications-section-title">Select application</p>
                  <input
                    type="search"
                    value={appSearch}
                    onChange={(e) => setAppSearch(e.target.value)}
                    placeholder="Search by program, university, country…"
                    className="applications-search-input applications-search-inline"
                    aria-label="Search applications"
                  />
                </div>
                {filteredTimelineApps.length === 0 ? (
                  <p className="applications-empty">
                    {timelineApps.length === 0 ? (
                      <>No applications yet. <Link to="/applications">Create one</Link> first.</>
                    ) : (
                      "No applications match your search."
                    )}
                  </p>
                ) : (
                  <div className="applications-card-list">
                    {filteredTimelineApps.map((app) => (
                      <article key={app.id} className="applications-card">
                        <div className="applications-card-main">
                          <h3 className="applications-card-title">
                            <Link to={`/applications/${app.id}`} className="applications-card-link">
                              {app.program.name}
                            </Link>
                          </h3>
                          <p className="applications-card-sub">
                            {app.program.university}
                            {app.program.country ? ` · ${app.program.country}` : ""}
                          </p>
                          <div style={{ marginTop: "0.5rem", display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
                            <span className="pill pill-status" data-status={app.status}>
                              {formatStatus(app.status)}
                            </span>
                            {app.decision_outcome ? (
                              <span className="pill pill-status pill-outcome" data-outcome={app.decision_outcome}>
                                {formatDecisionOutcome(app.decision_outcome)}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <div className="applications-card-actions">
                          <button type="button" className="button" onClick={() => goTab("timeline", app.id)}>
                            View Timeline
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === "documents" && (
          <div className="documents-tab-wrap">
            {appParam && docsApp ? (
              <>
                <div className="timeline-header">
                  <Link to="/applications?tab=documents" className="nav-back-link nav-back-link-corner">
                    ← Back to Documents list
                  </Link>
                  <div className="timeline-header-main">
                    <h2 className="timeline-header-title">
                      {docsApp.program?.name || "Documents"}
                    </h2>
                    <p className="timeline-header-sub">
                      {docsApp.program?.university || ""}
                      {docsApp.program?.country ? ` · ${docsApp.program.country}` : ""}
                    </p>
                    <div className="timeline-progress">
                      <span className="timeline-progress-text">
                        {documents.length} document{documents.length !== 1 ? "s" : ""}
                      </span>
                    </div>
                  </div>
                  <div className="timeline-header-actions">
                    <div className="timeline-switcher-wrap">
                      <p className="timeline-switcher-desc">Switch application to view or upload documents. Type to search when you have many.</p>
                      <ApplicationSearchPicker
                        id="documents-app-picker"
                        apps={applications}
                        value={docsApp.id}
                        onChange={(id) => goTab("documents", id)}
                        placeholder="Type to search application…"
                        aria-label="Select application"
                      />
                    </div>
                  </div>
                </div>
                <form onSubmit={handleUpload} encType="multipart/form-data" className="applications-upload-form">
                  <p className="applications-upload-hint" style={{ fontSize: "0.85rem", color: "var(--color-muted)", marginBottom: "0.5rem" }}>
                    Same type (e.g. CV, SOP) adds a new version instead of a new document.
                  </p>
                  <div className="applications-upload-form-row">
                    <input type="text" name="doc_type" placeholder="Type (cv, sop, transcript)" required />
                    <input type="text" name="requirement_type" placeholder="Requirement (optional)" />
                  </div>
                  <div className="applications-upload-form-row applications-upload-file-row">
                    <div className="applications-upload-file-wrap">
                      <button
                        type="button"
                        className="button button-secondary applications-upload-choose-btn"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        Choose File
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        name="file"
                        required
                        accept=".pdf,.doc,.docx"
                        className="applications-upload-file-hidden"
                        onChange={(e) => setUploadFileName(e.target.files?.[0]?.name || "")}
                      />
                      <p className="applications-upload-file-name" title={uploadFileName}>
                        {uploadFileName || "No file chosen"}
                      </p>
                    </div>
                    <button type="submit" className="button">
                      Upload
                    </button>
                  </div>
                </form>
                <div className="applications-title-row" style={{ marginBottom: "0.75rem" }}>
                  <p className="applications-section-title" style={{ marginBottom: 0 }}>
                    {documents.length} document{documents.length !== 1 ? "s" : ""} for {docsApp.program?.name} — {docsApp.program?.university}
                  </p>
                  <input
                    type="search"
                    value={docSearch}
                    onChange={(e) => setDocSearch(e.target.value)}
                    placeholder="Search by file name or type…"
                    className="applications-search-input applications-search-inline"
                    aria-label="Search documents"
                  />
                </div>
                {filteredDocuments.length === 0 ? (
                  <p className="applications-empty">
                    {documents.length === 0 ? "No documents yet. Upload one above." : "No documents match your search."}
                  </p>
                ) : (
                  <div>
                    {filteredDocuments.map((doc) => (
                      <article key={doc.mapping_id} className="applications-doc-card">
                        <div className="applications-doc-header">
                          <div>
                            <h3 className="applications-doc-title">{doc.label || doc.doc_type?.toUpperCase()}</h3>
                            <p className="applications-doc-meta">
                              {doc.doc_type}
                              {doc.requirement_type ? ` · ${doc.requirement_type}` : ""} · {doc.versions?.length || 0} version
                              {(doc.versions?.length || 0) !== 1 ? "s" : ""}
                            </p>
                          </div>
                          <button
                            type="button"
                            className="button button-secondary"
                            style={{ fontSize: "0.85rem", padding: "0.5rem 0.85rem" }}
                            onClick={() => handleUnmapDocument(doc.mapping_id)}
                          >
                            Remove
                          </button>
                        </div>
                        <div>
                          {(doc.versions || []).map((v) => (
                            <div key={v.id} className="applications-doc-version">
                              <span>
                                v{v.version_number} — {v.file_name || "file"} ({((v.file_size || 0) / 1024).toFixed(1)} KB)
                                {v.created_at ? (
                                  <span className="applications-doc-date"> · Updated: {new Date(v.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                                ) : ""}
                              </span>
                              <div style={{ display: "flex", gap: "0.5rem" }}>
                                <button
                                  type="button"
                                  className="button button-secondary"
                                  style={{ fontSize: "0.8rem", padding: "0.3rem 0.6rem" }}
                                  onClick={() => openRenameModal(doc.id, v.id, v.file_name || "")}
                                >
                                  Rename
                                </button>
                                {(doc.versions?.length || 0) > 1 && (
                                  <button
                                    type="button"
                                    className="button button-secondary"
                                    style={{ fontSize: "0.8rem", padding: "0.3rem 0.6rem" }}
                                    onClick={() => handleDeleteVersion(doc.id, v.id, doc.versions?.length || 0)}
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                        <form
                          onSubmit={(e) => handleAddVersion(e, doc.id)}
                          encType="multipart/form-data"
                          className="applications-doc-add-version"
                        >
                          <div className="applications-upload-file-wrap">
                            <button
                              type="button"
                              className="button button-secondary applications-upload-choose-btn"
                              onClick={() => document.getElementById(`add-version-file-${doc.id}`)?.click()}
                            >
                              Choose File
                            </button>
                            <input
                              id={`add-version-file-${doc.id}`}
                              type="file"
                              name="file"
                              required
                              accept=".pdf,.doc,.docx"
                              className="applications-upload-file-hidden"
                              onChange={(e) =>
                                setAddVersionFileNames((prev) => ({
                                  ...prev,
                                  [doc.id]: e.target.files?.[0]?.name || "",
                                }))
                              }
                            />
                            <p className="applications-upload-file-name" title={addVersionFileNames[doc.id] || ""}>
                              {addVersionFileNames[doc.id] || "No file chosen"}
                            </p>
                          </div>
                          <input type="text" name="notes" placeholder="Notes (optional)" style={{ flex: "1 1 140px", minWidth: 140 }} />
                          <button type="submit" className="button button-secondary">
                            Add version
                          </button>
                        </form>
                      </article>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="applications-title-row">
                  <p className="applications-section-title">Select application</p>
                  <input
                    type="search"
                    value={appSearch}
                    onChange={(e) => setAppSearch(e.target.value)}
                    placeholder="Search by program, university, country…"
                    className="applications-search-input applications-search-inline"
                    aria-label="Search applications"
                  />
                </div>
                {filteredApplications.length === 0 ? (
                  <p className="applications-empty">
                    {applications.length === 0 ? "No applications yet. Start one from the shortlist." : "No applications match your search."}
                  </p>
                ) : (
                  <div className="applications-card-list">
                    {filteredApplications.map((app) => (
                      <article key={app.id} className="applications-card">
                        <div className="applications-card-main">
                          <h3 className="applications-card-title">{app.program.name}</h3>
                          <p className="applications-card-sub">
                            {app.program.university}
                            {app.program.country ? ` · ${app.program.country}` : ""}
                          </p>
                          <span className="pill pill-status" data-status={app.status} style={{ marginTop: "0.5rem", display: "inline-block" }}>
                            {formatStatus(app.status)}
                          </span>
                          {app.decision_outcome ? (
                            <span
                              className="pill pill-status pill-outcome"
                              data-outcome={app.decision_outcome}
                              style={{ marginTop: "0.5rem", marginLeft: "0.5rem", display: "inline-block" }}
                            >
                              {formatDecisionOutcome(app.decision_outcome)}
                            </span>
                          ) : null}
                        </div>
                        <div className="applications-card-actions">
                          <button type="button" className="button" onClick={() => goTab("documents", app.id)}>
                            View Documents
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
        </section>
      </div>
    </>
  );
}

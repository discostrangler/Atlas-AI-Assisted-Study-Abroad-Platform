import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import PageHero from "../components/PageHero";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

async function fetchJson(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || data.detail || `Request failed ${response.status}`);
  }
  return response.json();
}

async function fetchFormData(path, formData, method = "POST") {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    body: formData,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || data.detail || `Request failed ${response.status}`);
  }
  return response.json();
}

const TAB_STYLE = {
  padding: "0.9rem 1.2rem",
  border: "none",
  background: "none",
  cursor: "pointer",
  fontWeight: 400,
};

export default function ApplicationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab") || "shortlist";
  const appParam = searchParams.get("app");

  const [appData, setAppData] = useState(null);
  const [timelineData, setTimelineData] = useState(null);
  const [docsData, setDocsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
    try {
      await fetchJson("/api/shortlist", { method: "POST", body: JSON.stringify({ program_id: programId }) });
      loadApps();
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleRemoveShortlist(programId) {
    if (!confirm("Remove from shortlist?")) return;
    try {
      await fetchJson(`/api/shortlist/${programId}`, { method: "DELETE" });
      loadApps();
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleStartApplication(programId) {
    try {
      await fetchJson("/api/applications", { method: "POST", body: JSON.stringify({ program_id: programId }) });
      loadApps();
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleStatusChange(appId, status) {
    try {
      await fetchJson(`/api/applications/${appId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      loadApps();
    } catch (e) {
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
      loadDocs();
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleUnmapDocument(mappingId) {
    if (!appParam || !confirm("Remove this document from this application?")) return;
    try {
      await fetchJson(`/api/applications/${appParam}/documents/${mappingId}`, { method: "DELETE" });
      loadDocs();
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleDeleteVersion(docId, versionId, versionsCount) {
    if (versionsCount <= 1) {
      alert("Cannot delete the last version.");
      return;
    }
    if (!confirm("Delete this version?")) return;
    try {
      await fetchJson(`/api/documents/${docId}/versions/${versionId}`, { method: "DELETE" });
      loadDocs();
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleAddVersion(e, docId) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await fetchFormData(`/api/documents/${docId}/versions`, fd);
      e.target.reset();
      loadDocs();
    } catch (e) {
      alert(e.message);
    }
  }


  if (loading && !appData) return <div className="page-content">Loading…</div>;
  if (error) return <div className="page-content">Error: {error}</div>;

  const { shortlisted = [], available_to_add = [], applications = [] } = appData || {};
  const { applications: timelineApps = [], selected_application } = timelineData || {};
  const { application: docsApp, documents = [] } = docsData || {};

  return (
    <>
      <PageHero
        eyebrow="Track Application"
        title="Application workflow and status tracking"
        summary="Manage your shortlist, applications, timeline, and documents."
      />

      <section className="planner-panel" style={{ marginTop: "1.5rem" }}>
        <div
          style={{
            display: "flex",
            gap: 0,
            borderBottom: "1px solid var(--border)",
            marginBottom: "1rem",
          }}
        >
          <button
            type="button"
            onClick={() => goTab("shortlist")}
            style={{
              ...TAB_STYLE,
              color: activeTab === "shortlist" ? "var(--accent)" : "var(--text-muted)",
              fontWeight: activeTab === "shortlist" ? 600 : 400,
              borderBottom: activeTab === "shortlist" ? "3px solid var(--accent)" : "3px solid transparent",
            }}
          >
            Shortlist <span className="pill-muted" style={{ marginLeft: "0.4rem" }}>{shortlisted.length}</span>
          </button>
          <button
            type="button"
            onClick={() => goTab("applications")}
            style={{
              ...TAB_STYLE,
              color: activeTab === "applications" ? "var(--accent)" : "var(--text-muted)",
              fontWeight: activeTab === "applications" ? 600 : 400,
              borderBottom: activeTab === "applications" ? "3px solid var(--accent)" : "3px solid transparent",
            }}
          >
            Applications <span className="pill-muted" style={{ marginLeft: "0.4rem" }}>{applications.length}</span>
          </button>
          <button
            type="button"
            onClick={() => goTab("timeline")}
            style={{
              ...TAB_STYLE,
              color: activeTab === "timeline" ? "var(--accent)" : "var(--text-muted)",
              fontWeight: activeTab === "timeline" ? 600 : 400,
              borderBottom: activeTab === "timeline" ? "3px solid var(--accent)" : "3px solid transparent",
            }}
          >
            Timeline
          </button>
          <button
            type="button"
            onClick={() => goTab("documents")}
            style={{
              ...TAB_STYLE,
              color: activeTab === "documents" ? "var(--accent)" : "var(--text-muted)",
              fontWeight: activeTab === "documents" ? 600 : 400,
              borderBottom: activeTab === "documents" ? "3px solid var(--accent)" : "3px solid transparent",
            }}
          >
            Documents <span className="pill-muted" style={{ marginLeft: "0.4rem" }}>{documents.length}</span>
          </button>
        </div>

        {activeTab === "shortlist" && (
          <div>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.75rem", marginBottom: "1rem" }}>
              <p className="planner-muted" style={{ margin: 0 }}>Not started to apply</p>
              {available_to_add.length > 0 ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const id = parseInt(e.target.program_id?.value, 10);
                    if (id) handleAddShortlist(id);
                  }}
                  style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginLeft: "auto" }}
                >
                  <select
                    name="program_id"
                    required
                    style={{
                      padding: "0.6rem 0.8rem",
                      borderRadius: 12,
                      border: "1px solid var(--border)",
                      minWidth: 200,
                    }}
                  >
                    <option value="">Add program…</option>
                    {available_to_add.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.university}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="button button-secondary">
                    Add
                  </button>
                </form>
              ) : (
                <p className="planner-muted" style={{ margin: "0 0 0 auto" }}>
                  All programs in shortlist. <Link to="/discovery">Browse Discovery</Link> to add more.
                </p>
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {shortlisted.length === 0 ? (
                <p className="planner-muted" style={{ padding: "2rem", textAlign: "center" }}>
                  {available_to_add.length > 0
                    ? "No programs in shortlist yet. Add above or browse Discovery."
                    : "All programs in shortlist. Browse Discovery to add more."}
                </p>
              ) : (
                shortlisted.map((p) => (
                  <div
                    key={p.id}
                    className="application-card"
                    style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}
                  >
                    <div>
                      <p className="application-title">{p.name}</p>
                      <p className="planner-muted" style={{ margin: 0 }}>
                        {p.university}
                        {p.country ? ` · ${p.country}` : ""}
                      </p>
                    </div>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <button type="button" className="button" onClick={() => handleStartApplication(p.id)}>
                        Start Application
                      </button>
                      <button type="button" className="button button-secondary" onClick={() => handleRemoveShortlist(p.id)}>
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === "applications" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            <p className="planner-muted" style={{ margin: "0 0 0.5rem" }}>Started / in progress</p>
            {applications.length === 0 ? (
              <p className="planner-muted" style={{ padding: "2rem", textAlign: "center" }}>
                No applications yet. Start one from the shortlist.
              </p>
            ) : (
              applications.map((app) => (
                <div
                  key={app.id}
                  className="application-card"
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}
                >
                  <div>
                    <p className="application-title">{app.program.name}</p>
                    <p className="planner-muted" style={{ margin: 0 }}>
                      {app.program.university}
                      {app.program.country ? ` · ${app.program.country}` : ""}
                    </p>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: "0.5rem" }}>
                      <select
                        value={app.status}
                        onChange={(e) => handleStatusChange(app.id, e.target.value)}
                        style={{
                          padding: "0.4rem 0.6rem",
                          borderRadius: 8,
                          border: "1px solid var(--border)",
                          fontSize: "0.88rem",
                        }}
                      >
                        <option value="not_started">Not started</option>
                        <option value="in_progress">In progress</option>
                        <option value="submitted">Submitted</option>
                        <option value="decision">Decision</option>
                      </select>
                      <span className="pill-muted">{app.status.replace("_", " ")}</span>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    <button type="button" className="button" onClick={() => goTab("timeline", app.id)}>
                      Timeline
                    </button>
                    <button type="button" className="button button-secondary" onClick={() => goTab("documents", app.id)}>
                      Documents
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "timeline" && (
          <div>
            {loading && !timelineData ? (
              <p className="planner-muted">Loading…</p>
            ) : selected_application ? (
              <>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "1rem",
                    marginBottom: "1rem",
                  }}
                >
                  <p className="planner-muted" style={{ margin: 0 }}>
                    {selected_application.program.name} — {selected_application.program.university}
                  </p>
                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                    <select
                      value={selected_application.id}
                      onChange={(e) => {
                        const id = e.target.value;
                        if (id) goTab("timeline", id);
                      }}
                      style={{
                        minWidth: 200,
                        padding: "0.5rem 0.75rem",
                        borderRadius: 12,
                        border: "1px solid var(--border)",
                      }}
                    >
                      <option value="">Switch application…</option>
                      {timelineApps.map((app) => (
                        <option key={app.id} value={app.id}>
                          {app.program.name} — {app.program.university}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="button button-secondary" onClick={() => goTab("timeline")}>
                      Back to list
                    </button>
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {selected_application.milestones?.map((m) => (
                    <div
                      key={m.id}
                      className={`timeline-milestone ${m.status === "completed" ? "completed" : ""}`}
                      style={{ padding: "1rem", borderBottom: "1px solid var(--border)" }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: "0.75rem",
                        }}
                      >
                        <strong>{m.name}</strong>
                        <span className="pill pill-status">{m.status.replace("_", " ")}</span>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                        {m.tasks?.map((t) => (
                          <label
                            key={t.id}
                            className={`timeline-task ${t.completed ? "done" : ""}`}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "0.5rem",
                              cursor: "pointer",
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={t.completed}
                              onChange={() => handleTaskToggle(t.id)}
                              style={{ width: 18, height: 18 }}
                            />
                            <span style={{ textDecoration: t.completed ? "line-through" : "none" }}>{t.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <p className="planner-muted" style={{ margin: "0 0 0.5rem" }}>Select application</p>
                {timelineApps.length === 0 ? (
                  <p className="planner-muted" style={{ padding: "2rem", textAlign: "center" }}>
                    No applications yet. <Link to="/applications">Create one</Link> first.
                  </p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    {timelineApps.map((app) => (
                      <div
                        key={app.id}
                        className="application-card"
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                        }}
                      >
                        <div>
                          <p className="application-title">{app.program.name}</p>
                          <p className="planner-muted" style={{ margin: 0 }}>
                            {app.program.university}
                            {app.program.country ? ` · ${app.program.country}` : ""}
                          </p>
                          <span className="pill-muted" style={{ marginTop: "0.5rem", display: "inline-block" }}>
                            {app.status.replace("_", " ")}
                          </span>
                        </div>
                        <div style={{ display: "flex", gap: "0.5rem" }}>
                          <button type="button" className="button" onClick={() => goTab("timeline", app.id)}>
                            View Timeline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === "documents" && (
          <div>
            {appParam && docsApp ? (
              <>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "1rem",
                    marginBottom: "1rem",
                  }}
                >
                  <p className="planner-muted" style={{ margin: 0 }}>
                    {docsApp.program.name} — {docsApp.program.university}
                  </p>
                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                    <select
                      value={docsApp.id}
                      onChange={(e) => {
                        const id = e.target.value;
                        if (id) goTab("documents", id);
                      }}
                      style={{
                        minWidth: 200,
                        padding: "0.5rem 0.75rem",
                        borderRadius: 12,
                        border: "1px solid var(--border)",
                      }}
                    >
                      <option value="">Switch application…</option>
                      {applications.map((app) => (
                        <option key={app.id} value={app.id}>
                          {app.program.name} — {app.program.university}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="button button-secondary" onClick={() => goTab("documents")}>
                      Back to list
                    </button>
                  </div>
                </div>
                <form
                  onSubmit={handleUpload}
                  encType="multipart/form-data"
                  style={{
                    display: "flex",
                    gap: "0.5rem",
                    alignItems: "center",
                    flexWrap: "wrap",
                    marginBottom: "1rem",
                  }}
                >
                  <input
                    type="text"
                    name="doc_type"
                    placeholder="Type (cv, sop, transcript)"
                    required
                    style={{
                      padding: "0.5rem 0.75rem",
                      borderRadius: 8,
                      border: "1px solid var(--border)",
                      minWidth: 160,
                    }}
                  />
                  <input type="text" name="requirement_type" placeholder="e.g. cv, sop" style={{ padding: "0.5rem 0.75rem", borderRadius: 8, border: "1px solid var(--border)", width: 100 }} />
                  <input type="file" name="file" required accept=".pdf,.doc,.docx" />
                  <button type="submit" className="button">
                    Upload
                  </button>
                </form>
                <p className="planner-muted" style={{ margin: "0 0 0.5rem" }}>
                  {documents.length} document{documents.length !== 1 ? "s" : ""} for this application
                </p>
                {documents.length === 0 ? (
                  <p className="planner-muted" style={{ padding: "2rem", textAlign: "center" }}>
                    No documents yet. Upload one above.
                  </p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    {documents.map((doc) => (
                      <article
                        key={doc.mapping_id}
                        style={{ padding: "1rem", borderBottom: "1px solid var(--border)" }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                          <div>
                            <h3 style={{ margin: "0 0 0.25rem" }}>{doc.label || doc.doc_type?.toUpperCase()}</h3>
                            <p className="planner-muted" style={{ margin: 0 }}>
                              {doc.doc_type}
                              {doc.requirement_type ? ` · ${doc.requirement_type}` : ""} · {doc.versions?.length || 0} version
                              {(doc.versions?.length || 0) !== 1 ? "s" : ""}
                            </p>
                          </div>
                          <button
                            type="button"
                            className="button button-secondary"
                            style={{ fontSize: "0.85rem", padding: "0.4rem 0.6rem" }}
                            onClick={() => handleUnmapDocument(doc.mapping_id)}
                          >
                            Remove from application
                          </button>
                        </div>
                        <div style={{ marginTop: "0.75rem" }}>
                          {(doc.versions || []).map((v) => (
                            <div
                              key={v.id}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                padding: "0.4rem 0",
                                fontSize: "0.9rem",
                                color: "var(--text-muted)",
                              }}
                            >
                              <span>
                                v{v.version_number} — {v.file_name || "file"} ({((v.file_size || 0) / 1024).toFixed(1)} KB)
                                {v.created_at ? ` · ${new Date(v.created_at).toISOString().slice(0, 10)}` : ""}
                              </span>
                              {(doc.versions?.length || 0) > 1 && (
                                <button
                                  type="button"
                                  className="button button-secondary"
                                  style={{ fontSize: "0.8rem", padding: "0.25rem 0.5rem" }}
                                  onClick={() => handleDeleteVersion(doc.id, v.id, doc.versions?.length || 0)}
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                        <form
                          onSubmit={(e) => handleAddVersion(e, doc.id)}
                          encType="multipart/form-data"
                          style={{
                            marginTop: "0.75rem",
                            display: "flex",
                            gap: "0.5rem",
                            alignItems: "center",
                            flexWrap: "wrap",
                          }}
                        >
                          <input type="file" name="file" required accept=".pdf,.doc,.docx" />
                          <input
                            type="text"
                            name="notes"
                            placeholder="Notes (optional)"
                            style={{
                              flex: 1,
                              minWidth: 120,
                              padding: "0.4rem 0.6rem",
                              borderRadius: 8,
                              border: "1px solid var(--border)",
                            }}
                          />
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
                <p className="planner-muted" style={{ margin: "0 0 0.5rem" }}>Select application</p>
                {applications.length === 0 ? (
                  <p className="planner-muted" style={{ padding: "2rem", textAlign: "center" }}>
                    No applications yet. <Link to="/applications">Create one</Link> first.
                  </p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    {applications.map((app) => (
                      <div
                        key={app.id}
                        className="application-card"
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                        }}
                      >
                        <div>
                          <p className="application-title">{app.program.name}</p>
                          <p className="planner-muted" style={{ margin: 0 }}>
                            {app.program.university}
                            {app.program.country ? ` · ${app.program.country}` : ""}
                          </p>
                          <span className="pill-muted" style={{ marginTop: "0.5rem", display: "inline-block" }}>
                            {app.status.replace("_", " ")}
                          </span>
                        </div>
                        <div style={{ display: "flex", gap: "0.5rem" }}>
                          <button type="button" className="button" onClick={() => goTab("documents", app.id)}>
                            View Documents
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>
    </>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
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

export default function ApplicationsPage() {
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState("shortlist");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const d = await fetchJson("/api/applications/overview");
      setData(d);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleAddShortlist(programId) {
    try {
      await fetchJson("/api/shortlist", {
        method: "POST",
        body: JSON.stringify({ program_id: programId }),
      });
      load();
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleRemoveShortlist(programId) {
    if (!confirm("Remove from shortlist?")) return;
    try {
      await fetchJson(`/api/shortlist/${programId}`, { method: "DELETE" });
      load();
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleStartApplication(programId) {
    try {
      await fetchJson("/api/applications", {
        method: "POST",
        body: JSON.stringify({ program_id: programId }),
      });
      load();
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
      load();
    } catch (e) {
      alert(e.message);
    }
  }

  if (loading) return <div className="page-content">Loading…</div>;
  if (error) return <div className="page-content">Error: {error}</div>;

  const { shortlisted = [], available_to_add = [], applications = [] } = data || {};

  return (
    <>
      <PageHero
        eyebrow="Track Application"
        title="Application workflow and status tracking"
        summary="Manage your shortlist and track progress by program."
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
            onClick={() => setActiveTab("shortlist")}
            style={{
              padding: "0.9rem 1.2rem",
              border: "none",
              background: "none",
              cursor: "pointer",
              color: activeTab === "shortlist" ? "var(--accent)" : "var(--text-muted)",
              fontWeight: activeTab === "shortlist" ? 600 : 400,
              borderBottom: activeTab === "shortlist" ? "3px solid var(--accent)" : "3px solid transparent",
            }}
          >
            Shortlist <span className="pill-muted" style={{ marginLeft: "0.4rem" }}>{shortlisted.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("applications")}
            style={{
              padding: "0.9rem 1.2rem",
              border: "none",
              background: "none",
              cursor: "pointer",
              color: activeTab === "applications" ? "var(--accent)" : "var(--text-muted)",
              fontWeight: activeTab === "applications" ? 600 : 400,
              borderBottom: activeTab === "applications" ? "3px solid var(--accent)" : "3px solid transparent",
            }}
          >
            Applications <span className="pill-muted" style={{ marginLeft: "0.4rem" }}>{applications.length}</span>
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
                    <Link to={`/timeline?app=${app.id}`} className="button">
                      Timeline
                    </Link>
                    <Link to="/documents" className="button button-secondary">
                      Documents
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </>
  );
}

import { useEffect, useState } from "react";
import PageHero from "../components/PageHero";
import { deleteAdminUser, getAdminUser, getAdminUsers, updateAdminUser } from "../api/adminApi";

function buildDraft(user) {
  return {
    email: user.email || "",
    full_name: user.full_name || "",
    role: user.role || "student",
    is_active: Boolean(user.is_active),
    is_staff: Boolean(user.is_staff),
    is_superuser: Boolean(user.is_superuser),
  };
}

function profileRowsForDetail(detail) {
  const profile = detail?.profile || {};
  if (detail?.role === "student") {
    return [
      ["Citizenship", profile.citizenship || "-"],
      ["Current Education", profile.current_education || "-"],
      ["Target Country", profile.target_country || "-"],
      ["Target Degrees", Array.isArray(profile.target_degrees) ? profile.target_degrees.join(", ") || "-" : "-"],
    ];
  }
  if (detail?.role === "recruiter") {
    return [
      ["University", profile.university_name || "-"],
      ["Job Title", profile.job_title || "-"],
      ["Department", profile.department || "-"],
      ["Work Email", profile.work_email || "-"],
    ];
  }
  return [];
}

export default function AdminUsersPage({ currentUser }) {
  const [users, setUsers] = useState([]);
  const [details, setDetails] = useState({});
  const [expanded, setExpanded] = useState({});
  const [editing, setEditing] = useState({});
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function loadUsers({ silent = false } = {}) {
    if (!silent) {
      setLoading(true);
    }
    setError("");
    try {
      const data = await getAdminUsers();
      const rows = data.users || [];
      setUsers(rows);
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function toggleDetail(userId) {
    const next = !expanded[userId];
    setExpanded((prev) => ({ ...prev, [userId]: next }));
    if (!next || details[userId]) return;

    try {
      const detail = await getAdminUser(userId);
      setDetails((prev) => ({ ...prev, [userId]: detail }));
      setDrafts((prev) => ({ ...prev, [userId]: buildDraft(detail) }));
    } catch (err) {
      setError(err.message);
    }
  }

  function setDraft(userId, field, value) {
    setDrafts((prev) => ({
      ...prev,
      [userId]: {
        ...(prev[userId] || {}),
        [field]: value,
      },
    }));
  }

  async function saveUser(userId) {
    setError("");
    setStatus(`Saving user #${userId}...`);
    try {
      const updated = await updateAdminUser(userId, drafts[userId] || {});
      setDetails((prev) => ({ ...prev, [userId]: updated }));
      setEditing((prev) => ({ ...prev, [userId]: false }));
      setStatus(`User #${userId} saved.`);
      await loadUsers({ silent: true });
    } catch (err) {
      setError(err.message);
      setStatus("");
    }
  }

  async function deactivateUser(userId) {
    setError("");
    setStatus(`Deactivating user #${userId}...`);
    try {
      await deleteAdminUser(userId, false);
      setStatus(`User #${userId} deactivated.`);
      await loadUsers({ silent: true });
      const detail = await getAdminUser(userId);
      setDetails((prev) => ({ ...prev, [userId]: detail }));
      setDrafts((prev) => ({ ...prev, [userId]: buildDraft(detail) }));
    } catch (err) {
      setError(err.message);
      setStatus("");
    }
  }

  async function hardDeleteUser(userId) {
    setError("");
    setStatus(`Deleting user #${userId}...`);
    try {
      await deleteAdminUser(userId, true);
      setStatus(`User #${userId} deleted.`);
      setExpanded((prev) => ({ ...prev, [userId]: false }));
      await loadUsers({ silent: true });
    } catch (err) {
      setError(err.message);
      setStatus("");
    }
  }

  return (
    <>
      <PageHero
        eyebrow="Admin"
        title="User Accounts"
        summary="Review account status quickly. Expand details to inspect profile and related activity."
      />

      <section className="status-slot">
        {status ? <section className="planner-banner">{status}</section> : null}
        {error ? <section className="planner-banner planner-banner-error">{error}</section> : null}
      </section>

      <section className="planner-panel">
        <h2>User List</h2>
        {loading ? <p>Loading...</p> : null}
        {!loading && users.length === 0 ? <p>No users found.</p> : null}
        {!loading && users.length > 0 ? (
          <div className="requirements-list">
            {users.map((user) => {
              const detail = details[user.id];
              const isExpanded = Boolean(expanded[user.id]);
              const isEditing = Boolean(editing[user.id]);
              const draft = drafts[user.id] || buildDraft(detail || user);
              const isSelf = Number(currentUser?.id) === Number(user.id);
              return (
                <article key={user.id} className="admin-user-row">
                  <div className="admin-list-head">
                    <div className="admin-user-identity">
                      <strong>#{user.id}</strong> {user.full_name || "(No name)"} · {user.email}
                    </div>
                    <span className={user.is_active ? "state-pill state-pill-active" : "state-pill state-pill-inactive"}>
                      {user.is_active ? "Active" : "Deactivated"}
                    </span>
                    <button type="button" className="button button-secondary" onClick={() => toggleDetail(user.id)}>
                      {isExpanded ? "Hide Detail" : "Detail"}
                    </button>
                  </div>

                  {isExpanded ? (
                    <div className="admin-detail-panel">
                      {!detail ? (
                        <p>Loading detail...</p>
                      ) : (
                        <>
                          {!isEditing ? (
                            <>
                              <div className="admin-detail-grid">
                                <div>Role: {detail.role || "-"}</div>
                                <div>Staff: {String(detail.is_staff)}</div>
                                <div>Superuser: {String(detail.is_superuser)}</div>
                              </div>
                              <div className="admin-activity">
                                <p><strong>Profile</strong></p>
                                {profileRowsForDetail(detail).length === 0 ? (
                                  <p>None</p>
                                ) : (
                                  <ul className="admin-profile-list">
                                    {profileRowsForDetail(detail).map(([label, value]) => (
                                      <li key={label}>
                                        <strong>{label}:</strong> {value}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                              {detail.role === "student" ? (
                                <div className="admin-activity">
                                  <p><strong>Shortlist</strong></p>
                                  {(detail.student_activity?.shortlisted || []).length === 0 ? <p>None</p> : (
                                    <ul>
                                      {(detail.student_activity?.shortlisted || []).map((item) => (
                                        <li key={item.id}>{item.name} - {item.university}</li>
                                      ))}
                                    </ul>
                                  )}
                                  <p><strong>Applications</strong></p>
                                  {(detail.student_activity?.applications || []).length === 0 ? <p>None</p> : (
                                    <ul>
                                      {(detail.student_activity?.applications || []).map((app) => (
                                        <li key={app.id}>{app.program.name} - {app.status}</li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              ) : null}
                              {detail.role === "recruiter" ? (
                                <div className="admin-activity">
                                  <p><strong>Published Programs</strong></p>
                                  {(detail.recruiter_activity?.programs || []).length === 0 ? <p>None</p> : (
                                    <ul>
                                      {(detail.recruiter_activity?.programs || []).map((program) => (
                                        <li key={program.id}>{program.name} - {program.university} {program.is_active ? "" : "(inactive)"}</li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              ) : null}
                              <div className="profile-actions-row">
                                <button type="button" className="button" onClick={() => setEditing((prev) => ({ ...prev, [user.id]: true }))}>
                                  Edit
                                </button>
                                {!isSelf && detail.is_active ? (
                                  <button type="button" className="button button-secondary" onClick={() => deactivateUser(user.id)}>
                                    Deactivate
                                  </button>
                                ) : null}
                                {!isSelf ? (
                                  <button type="button" className="button button-secondary" onClick={() => hardDeleteUser(user.id)}>
                                    Hard Delete
                                  </button>
                                ) : null}
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="applications-upload-form-row profile-form-grid-tight">
                                <label>Email<input value={draft.email} onChange={(e) => setDraft(user.id, "email", e.target.value)} /></label>
                                <label>Full name<input value={draft.full_name} onChange={(e) => setDraft(user.id, "full_name", e.target.value)} /></label>
                                <label>Role
                                  <select value={draft.role} onChange={(e) => setDraft(user.id, "role", e.target.value)}>
                                    <option value="student">student</option>
                                    <option value="recruiter">recruiter</option>
                                    <option value="admin">admin</option>
                                  </select>
                                </label>
                              </div>
                              <div className="profile-actions-row">
                                <label><input type="checkbox" checked={Boolean(draft.is_active)} onChange={(e) => setDraft(user.id, "is_active", e.target.checked)} /> Active</label>
                                <label><input type="checkbox" checked={Boolean(draft.is_staff)} onChange={(e) => setDraft(user.id, "is_staff", e.target.checked)} /> Staff</label>
                                <label><input type="checkbox" checked={Boolean(draft.is_superuser)} onChange={(e) => setDraft(user.id, "is_superuser", e.target.checked)} /> Superuser</label>
                              </div>
                              <div className="profile-actions-row">
                                <button type="button" className="button" onClick={() => saveUser(user.id)}>Save</button>
                                <button type="button" className="button button-secondary" onClick={() => setEditing((prev) => ({ ...prev, [user.id]: false }))}>
                                  Cancel
                                </button>
                              </div>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : null}
      </section>
    </>
  );
}

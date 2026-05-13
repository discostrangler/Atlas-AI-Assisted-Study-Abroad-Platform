import { useEffect, useMemo, useState } from "react";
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
  const [error, setError] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [dateSort, setDateSort] = useState("newest");

  const filteredUsers = useMemo(() => {
    const filtered = users.filter(
      (u) => roleFilter === "all" || (u.role || "") === roleFilter,
    );
    const sorted = [...filtered].sort((a, b) => {
      const ta = a.date_joined ? new Date(a.date_joined).getTime() : 0;
      const tb = b.date_joined ? new Date(b.date_joined).getTime() : 0;
      return dateSort === "oldest" ? ta - tb : tb - ta;
    });
    return sorted;
  }, [users, roleFilter, dateSort]);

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

  function patchUserRow(userId, patch) {
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...patch } : u)));
  }

  async function saveUser(userId) {
    setError("");
    try {
      const updated = await updateAdminUser(userId, drafts[userId] || {});
      setDetails((prev) => ({ ...prev, [userId]: updated }));
      setEditing((prev) => ({ ...prev, [userId]: false }));
      patchUserRow(userId, {
        email: updated.email,
        full_name: updated.full_name,
        role: updated.role,
        is_active: updated.is_active,
      });
    } catch (err) {
      setError(err.message);
    }
  }

  async function setUserActive(userId, isActive) {
    setError("");
    patchUserRow(userId, { is_active: isActive });
    setDetails((prev) => (prev[userId] ? { ...prev, [userId]: { ...prev[userId], is_active: isActive } } : prev));
    try {
      if (isActive) {
        await updateAdminUser(userId, { is_active: true });
      } else {
        await deleteAdminUser(userId, false);
      }
    } catch (err) {
      setError(err.message);
      patchUserRow(userId, { is_active: !isActive });
      setDetails((prev) => (prev[userId] ? { ...prev, [userId]: { ...prev[userId], is_active: !isActive } } : prev));
    }
  }

  async function hardDeleteUser(userId) {
    setError("");
    const snapshot = users;
    setUsers((prev) => prev.filter((u) => u.id !== userId));
    setExpanded((prev) => ({ ...prev, [userId]: false }));
    try {
      await deleteAdminUser(userId, true);
    } catch (err) {
      setError(err.message);
      setUsers(snapshot);
    }
  }

  return (
    <>
      <PageHero
        eyebrow="Admin"
        title="User Accounts"
        summary="Review account status quickly. Expand details to inspect profile and related activity."
      />

      {error ? (
        <section className="status-slot">
          <section className="planner-banner planner-banner-error">{error}</section>
        </section>
      ) : null}

      <section className="planner-panel">
        <div className="admin-user-list-header">
          <div className="admin-user-list-title">
            <h2>User List</h2>
            {!loading ? (
              <span className="admin-user-filters-count">
                {filteredUsers.length} of {users.length}
              </span>
            ) : null}
          </div>
          <div className="admin-user-filters">
            <label>
              <span>User type</span>
              <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                <option value="all">All</option>
                <option value="student">Student</option>
                <option value="recruiter">Recruiter</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            <label>
              <span>Sort by date</span>
              <select value={dateSort} onChange={(e) => setDateSort(e.target.value)}>
                <option value="newest">Newest to oldest</option>
                <option value="oldest">Oldest to newest</option>
              </select>
            </label>
          </div>
        </div>
        {loading ? <p>Loading...</p> : null}
        {!loading && users.length === 0 ? <p>No users found.</p> : null}
        {!loading && users.length > 0 && filteredUsers.length === 0 ? (
          <p>No users match the current filters.</p>
        ) : null}
        {!loading && filteredUsers.length > 0 ? (
          <div className="requirements-list">
            {filteredUsers.map((user) => {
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
                                {!isSelf ? (
                                  detail.is_active ? (
                                    <button type="button" className="button button-secondary" onClick={() => setUserActive(user.id, false)}>
                                      Deactivate
                                    </button>
                                  ) : (
                                    <button type="button" className="button button-secondary" onClick={() => setUserActive(user.id, true)}>
                                      Reactivate
                                    </button>
                                  )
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

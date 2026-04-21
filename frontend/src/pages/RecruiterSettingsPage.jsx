import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  createRecruiterTeamInvite,
  deleteRecruiterTeamInvite,
  getRecruiterBranding,
  getRecruiterNotifications,
  listRecruiterApiKeys,
  listRecruiterTeam,
  patchRecruiterBranding,
  patchRecruiterNotifications,
  revokeRecruiterApiKey,
  rotateRecruiterApiKey,
} from "../api/recruiterApi";
import PageHero from "../components/PageHero";

const NOTIF_LABELS = {
  new_submission: "New application submitted",
  lor_received: "LOR received or overdue reminder",
  deadline_soon: "Listing deadline within 14 days",
  weekly_digest: "Weekly digest (volume, pipeline)",
  committee_message: "Committee announcements & system notices",
};

const ROLE_LABELS = {
  admin: "Admin",
  reviewer: "Reviewer",
  readonly: "Read-only",
};

const STATUS_LABELS = {
  pending: "Pending",
  active: "Active",
  revoked: "Revoked",
};

export default function RecruiterSettingsPage() {
  // ─── Branding ─────────────────────────────────────────────────────────
  const [branding, setBranding] = useState(null);
  const [brandingBusy, setBrandingBusy] = useState(false);
  const [brandingError, setBrandingError] = useState("");

  // ─── Notifications ────────────────────────────────────────────────────
  const [notif, setNotif] = useState(null);
  const [notifBusy, setNotifBusy] = useState(false);
  const [notifError, setNotifError] = useState("");

  // ─── Team ─────────────────────────────────────────────────────────────
  const [team, setTeam] = useState([]);
  const [teamError, setTeamError] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState("reviewer");
  const [inviteBusy, setInviteBusy] = useState(false);

  // ─── API keys ─────────────────────────────────────────────────────────
  const [apiKeys, setApiKeys] = useState([]);
  const [apiKeysError, setApiKeysError] = useState("");
  const [apiKeysBusy, setApiKeysBusy] = useState(false);
  const [newTokenPreview, setNewTokenPreview] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadAll() {
      try {
        const [b, n, t, k] = await Promise.all([
          getRecruiterBranding().catch((e) => {
            setBrandingError(e?.message || "Failed to load branding");
            return null;
          }),
          getRecruiterNotifications().catch((e) => {
            setNotifError(e?.message || "Failed to load notifications");
            return null;
          }),
          listRecruiterTeam().catch((e) => {
            setTeamError(e?.message || "Failed to load team");
            return null;
          }),
          listRecruiterApiKeys().catch((e) => {
            setApiKeysError(e?.message || "Failed to load API keys");
            return null;
          }),
        ]);
        if (!active) return;
        if (b) setBranding(b);
        if (n) setNotif(n);
        if (t && Array.isArray(t.members)) setTeam(t.members);
        if (k && Array.isArray(k.keys)) setApiKeys(k.keys);
      } catch (_e) {
        // Individual catches handled above.
      }
    }
    loadAll();
    return () => {
      active = false;
    };
  }, []);

  // ─── Branding handlers ────────────────────────────────────────────────
  function setBrandingField(key, value) {
    setBranding((b) => ({ ...(b || {}), [key]: value }));
  }

  async function onSaveBranding() {
    setBrandingBusy(true);
    setBrandingError("");
    try {
      const patch = {
        university_name: branding?.university_name || "",
        department: branding?.department || "",
        job_title: branding?.job_title || "",
        work_email: branding?.work_email || "",
        public_tagline: branding?.public_tagline || "",
        primary_accent: branding?.primary_accent || "",
        logo_path: branding?.logo_path || "",
      };
      const saved = await patchRecruiterBranding(patch);
      setBranding(saved);
    } catch (e) {
      setBrandingError(e?.message || "Save failed");
    } finally {
      setBrandingBusy(false);
    }
  }

  // ─── Notifications handlers ───────────────────────────────────────────
  function toggleNotif(field) {
    setNotif((n) => ({ ...(n || {}), [field]: !n?.[field] }));
  }

  async function onSaveNotif() {
    setNotifBusy(true);
    setNotifError("");
    try {
      const patch = Object.fromEntries(
        Object.keys(NOTIF_LABELS).map((k) => [k, Boolean(notif?.[k])]),
      );
      const saved = await patchRecruiterNotifications(patch);
      setNotif(saved);
    } catch (e) {
      setNotifError(e?.message || "Save failed");
    } finally {
      setNotifBusy(false);
    }
  }

  // ─── Team handlers ────────────────────────────────────────────────────
  async function onInvite() {
    const email = inviteEmail.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      window.alert("Enter a valid email.");
      return;
    }
    setInviteBusy(true);
    try {
      const created = await createRecruiterTeamInvite({
        email,
        full_name: inviteName.trim(),
        role: inviteRole,
      });
      setTeam((t) => [created, ...t]);
      setInviteEmail("");
      setInviteName("");
      setInviteRole("reviewer");
    } catch (e) {
      window.alert(e?.message || "Invite failed");
    } finally {
      setInviteBusy(false);
    }
  }

  async function onRemoveMember(id, label) {
    const ok = window.confirm(`Remove team invite ${label}? This does not delete their Atlas account (if any).`);
    if (!ok) return;
    try {
      await deleteRecruiterTeamInvite(id);
      setTeam((t) => t.filter((m) => m.id !== id));
    } catch (e) {
      window.alert(e?.message || "Remove failed");
    }
  }

  // ─── API key handlers ─────────────────────────────────────────────────
  async function onRotateApiKey() {
    const ok = window.confirm(
      "Rotate API key? Existing active keys will be revoked and the new token is shown only once.",
    );
    if (!ok) return;
    setApiKeysBusy(true);
    try {
      const res = await rotateRecruiterApiKey("primary");
      const refreshed = await listRecruiterApiKeys();
      setApiKeys(refreshed.keys || []);
      setNewTokenPreview({ token: res.token, key: res.key });
    } catch (e) {
      window.alert(e?.message || "Rotate failed");
    } finally {
      setApiKeysBusy(false);
    }
  }

  async function onRevokeKey(id) {
    const ok = window.confirm("Revoke this API key?");
    if (!ok) return;
    try {
      await revokeRecruiterApiKey(id);
      const refreshed = await listRecruiterApiKeys();
      setApiKeys(refreshed.keys || []);
    } catch (e) {
      window.alert(e?.message || "Revoke failed");
    }
  }

  const activeKey = apiKeys.find((k) => k.active) || null;

  return (
    <>
      <PageHero
        eyebrow="Recruiter"
        title="Settings & team"
        summary="Institution branding, who can access the portal, email notifications, and API keys — all persisted on the backend."
      />

      <div className="rset-layout">
        <div className="rset-main">
          {/* Branding */}
          <section className="planner-panel rset-panel">
            <h2 className="rset-h2">Institution & branding</h2>
            <p className="rset-lead">
              Information shown to applicants on public-facing pages. Saves write to your RecruiterProfile.
            </p>
            {brandingError ? <p className="rset-muted" style={{ color: "var(--danger, #b91c1c)" }}>{brandingError}</p> : null}
            <div className="rset-field-grid">
              <label className="rset-field">
                Institution name
                <input
                  className="rset-input"
                  value={branding?.university_name || ""}
                  onChange={(e) => setBrandingField("university_name", e.target.value)}
                  disabled={branding == null}
                />
              </label>
              <label className="rset-field">
                Unit / department
                <input
                  className="rset-input"
                  value={branding?.department || ""}
                  onChange={(e) => setBrandingField("department", e.target.value)}
                  disabled={branding == null}
                />
              </label>
            </div>
            <label className="rset-field rset-field--block">
              Public tagline
              <input
                className="rset-input"
                value={branding?.public_tagline || ""}
                placeholder="Graduate admissions — rigorous programs, transparent requirements."
                onChange={(e) => setBrandingField("public_tagline", e.target.value)}
                disabled={branding == null}
              />
            </label>
            <div className="rset-brand-row">
              <div className="rset-logo-placeholder" aria-hidden="true">
                Logo
              </div>
              <div>
                <p className="rset-muted">Institution logo path (relative URL; upload flow not wired).</p>
                <input
                  className="rset-input"
                  value={branding?.logo_path || ""}
                  onChange={(e) => setBrandingField("logo_path", e.target.value)}
                  placeholder="/media/institution/logo.png"
                  disabled={branding == null}
                />
              </div>
            </div>
            <label className="rset-field rset-field--narrow">
              Primary accent (hex)
              <input
                className="rset-input"
                value={branding?.primary_accent || ""}
                placeholder="#6d28d9"
                onChange={(e) => setBrandingField("primary_accent", e.target.value)}
                disabled={branding == null}
              />
            </label>
            <button
              type="button"
              className="button"
              onClick={onSaveBranding}
              disabled={brandingBusy || branding == null}
              style={{ marginTop: "0.75rem" }}
            >
              {brandingBusy ? "Saving…" : "Save branding"}
            </button>
          </section>

          {/* Team */}
          <section className="planner-panel rset-panel">
            <div className="rset-panel-head">
              <div>
                <h2 className="rset-h2">Team & permissions</h2>
                <p className="rset-lead">
                  Invite records persist to <code>accounts_recruiterteaminvite</code>. Invites do not send email — share
                  the portal URL with the invitee.
                </p>
              </div>
            </div>
            {teamError ? <p className="rset-muted" style={{ color: "var(--danger, #b91c1c)" }}>{teamError}</p> : null}
            <div className="rset-invite-form" style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
              <input
                className="rset-input"
                placeholder="reviewer@school.edu"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
              />
              <input
                className="rset-input"
                placeholder="Full name (optional)"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
              />
              <select className="rset-input" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                <option value="admin">Admin</option>
                <option value="reviewer">Reviewer</option>
                <option value="readonly">Read-only</option>
              </select>
              <button type="button" className="button" disabled={inviteBusy} onClick={onInvite}>
                {inviteBusy ? "Saving…" : "Invite member"}
              </button>
            </div>
            <div className="rset-table-wrap">
              <table className="rset-table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Email</th>
                    <th scope="col">Role</th>
                    <th scope="col">Status</th>
                    <th scope="col">Invited</th>
                    <th scope="col" className="rset-col-actions">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {team.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="rset-muted" style={{ padding: "0.75rem" }}>
                        No team members yet. Use the form above to add one.
                      </td>
                    </tr>
                  ) : (
                    team.map((m) => (
                      <tr key={m.id}>
                        <td>{m.full_name || "—"}</td>
                        <td className="rset-muted">{m.email}</td>
                        <td>
                          <span className={`rset-role rset-role--${m.role}`}>{ROLE_LABELS[m.role] || m.role}</span>
                        </td>
                        <td>{STATUS_LABELS[m.status] || m.status}</td>
                        <td className="rset-muted">{(m.created_at || "").slice(0, 10)}</td>
                        <td className="rset-col-actions">
                          <button
                            type="button"
                            className="button-link"
                            onClick={() => onRemoveMember(m.id, `${m.email}`)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Notifications */}
          <section className="planner-panel rset-panel">
            <h2 className="rset-h2">Email notifications</h2>
            <p className="rset-lead">
              Stored in <code>accounts_recruiternotificationpref</code>. Email delivery itself is not implemented —
              these flags are persisted so future delivery infra can read them.
            </p>
            {notifError ? <p className="rset-muted" style={{ color: "var(--danger, #b91c1c)" }}>{notifError}</p> : null}
            <ul className="rset-notif-list">
              {Object.entries(NOTIF_LABELS).map(([key, label]) => (
                <li key={key}>
                  <label className="rset-toggle">
                    <input
                      type="checkbox"
                      checked={Boolean(notif?.[key])}
                      onChange={() => toggleNotif(key)}
                      disabled={notif == null}
                    />
                    <span>{label}</span>
                  </label>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="button"
              onClick={onSaveNotif}
              disabled={notifBusy || notif == null}
            >
              {notifBusy ? "Saving…" : "Save preferences"}
            </button>
          </section>

          {/* API keys */}
          <section className="planner-panel rset-panel">
            <h2 className="rset-h2">API access</h2>
            <p className="rset-lead">
              Persisted as hashed records in <code>accounts_recruiterapikey</code>. The plaintext token is shown once
              on rotate and then discarded.
            </p>
            {apiKeysError ? <p className="rset-muted" style={{ color: "var(--danger, #b91c1c)" }}>{apiKeysError}</p> : null}
            <dl className="rset-dl">
              <div>
                <dt>Active key</dt>
                <dd className="rset-api-row">
                  <code className="rset-code">
                    {activeKey ? `atlas_live_••••••••••••${activeKey.key_last4}` : "(none yet — rotate to create one)"}
                  </code>
                  <button type="button" className="button button-secondary" onClick={onRotateApiKey} disabled={apiKeysBusy}>
                    {apiKeysBusy ? "Rotating…" : "Rotate"}
                  </button>
                  {activeKey ? (
                    <button type="button" className="button-link" onClick={() => onRevokeKey(activeKey.id)}>
                      Revoke
                    </button>
                  ) : null}
                </dd>
              </div>
              {apiKeys.length > 1 ? (
                <div>
                  <dt>All keys</dt>
                  <dd>
                    <ul className="rset-key-history">
                      {apiKeys.map((k) => (
                        <li key={k.id}>
                          <code className="rset-code">atlas_live_••••{k.key_last4}</code>{" "}
                          <span className="rset-muted">
                            created {(k.created_at || "").slice(0, 10)}
                            {k.revoked_at ? ` · revoked ${k.revoked_at.slice(0, 10)}` : " · active"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>
        </div>

        <aside className="rset-aside">
          <section className="planner-panel rset-panel rset-panel--compliance">
            <h2 className="rset-h2">Compliance & policies</h2>
            <p className="rset-lead">Applicants see these on public pages; keep links current.</p>
            <ul className="rset-compliance">
              <li>
                <a href="https://www.stanford.edu/site/nondiscrimination/" target="_blank" rel="noreferrer">
                  Nondiscrimination policy
                </a>
                <span className="rset-muted"> — equal opportunity statement (example pattern).</span>
              </li>
              <li>
                <a href="https://www.harvard.edu/privacy-policy/" target="_blank" rel="noreferrer">
                  Privacy policy
                </a>
                <span className="rset-muted"> — data handling (placeholder URL).</span>
              </li>
              <li>
                <strong>April 15 Resolution</strong>
                <span className="rset-muted">
                  {" "}
                  — U.S. programs commonly follow the CGS resolution: admitted students have until April 15 to respond to funded offers.
                </span>
              </li>
              <li>
                <strong>One application per cycle</strong>
                <span className="rset-muted"> — Enforce a single application per cycle where your policy requires it.</span>
              </li>
            </ul>
          </section>

          <section className="planner-panel rset-panel">
            <h2 className="rset-h2">Related</h2>
            <ul className="rset-related">
              <li>
                <Link to="/recruiter/postings">Supplemental application postings (PDFs & notes)</Link>
              </li>
              <li>
                <Link to="/listings">My listings</Link>
              </li>
              <li>
                <Link to="/programs/new">Listing editor</Link>
              </li>
            </ul>
          </section>
        </aside>
      </div>

      {newTokenPreview ? (
        <div
          className="rin-modal-overlay"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewTokenPreview(null);
          }}
        >
          <div className="rin-modal-panel confirm-modal-panel" role="dialog" aria-modal="true">
            <h2 className="rin-modal-title">New API token</h2>
            <p className="rin-modal-sub">
              Copy this now — it is never shown again. The hash is stored as{" "}
              <code>atlas_live_••••{newTokenPreview.key?.key_last4}</code>.
            </p>
            <textarea
              readOnly
              className="rin-modal-body-preview"
              rows={3}
              value={newTokenPreview.token}
              onClick={(e) => e.target.select()}
            />
            <div className="rin-modal-actions">
              <button type="button" className="button" onClick={() => setNewTokenPreview(null)}>
                I have copied it — close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

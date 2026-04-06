import { useState } from "react";
import { Link } from "react-router-dom";
import PageHero from "../components/PageHero";
import { RECRUITER_MOCK_TEAM, ROLE_LABELS } from "../data/recruiterMockSettings";

const NOTIF_DEFAULTS = {
  newSubmission: true,
  lorReceived: true,
  deadlineSoon: true,
  weeklyDigest: false,
  committeeMessage: true,
};

export default function RecruiterSettingsPage({ currentUser }) {
  const school = currentUser?.profile?.university_name || "School of Engineering";
  const dept = currentUser?.profile?.department || "Graduate admissions";
  const [notif, setNotif] = useState(NOTIF_DEFAULTS);

  function toggleNotif(key) {
    setNotif((n) => ({ ...n, [key]: !n[key] }));
  }

  function stub(msg) {
    window.alert(`${msg} (not wired to API yet).`);
  }

  return (
    <>
      <PageHero
        eyebrow="Recruiter"
        title="Settings & team"
        summary="Institution branding, who can access the portal, email notifications, compliance links, and integration placeholders."
      />

      <div className="rset-layout">
        <div className="rset-main">
          <section className="planner-panel rset-panel">
            <h2 className="rset-h2">Institution & branding</h2>
            <p className="rset-lead">Information shown to applicants on public-facing pages (mock fields).</p>
            <div className="rset-field-grid">
              <label className="rset-field">
                Institution name
                <input className="rset-input" readOnly defaultValue={school} />
              </label>
              <label className="rset-field">
                Unit / department
                <input className="rset-input" readOnly defaultValue={dept} />
              </label>
            </div>
            <label className="rset-field rset-field--block">
              Public tagline
              <input
                className="rset-input"
                readOnly
                defaultValue="Graduate admissions — rigorous programs, transparent requirements."
              />
            </label>
            <div className="rset-brand-row">
              <div className="rset-logo-placeholder" aria-hidden="true">
                Logo
              </div>
              <div>
                <p className="rset-muted">Institution logo (SVG or PNG, min. 240×80)</p>
                <button type="button" className="button button-secondary" onClick={() => stub("Upload logo")}>
                  Upload
                </button>
              </div>
            </div>
            <label className="rset-field rset-field--narrow">
              Primary accent (hex)
              <input className="rset-input" readOnly defaultValue="#6d28d9" />
            </label>
          </section>

          <section className="planner-panel rset-panel">
            <div className="rset-panel-head">
              <div>
                <h2 className="rset-h2">Team & permissions</h2>
                <p className="rset-lead">Admins manage listings; reviewers score applications; read-only can view analytics.</p>
              </div>
              <button type="button" className="button" onClick={() => stub("Invite team member")}>
                Invite member
              </button>
            </div>
            <div className="rset-table-wrap">
              <table className="rset-table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Email</th>
                    <th scope="col">Role</th>
                    <th scope="col">Last active</th>
                    <th scope="col" className="rset-col-actions">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {RECRUITER_MOCK_TEAM.map((m) => (
                    <tr key={m.id}>
                      <td>{m.name}</td>
                      <td className="rset-muted">{m.email}</td>
                      <td>
                        <span className={`rset-role rset-role--${m.role}`}>{ROLE_LABELS[m.role]}</span>
                      </td>
                      <td className="rset-muted">{m.lastActive}</td>
                      <td className="rset-col-actions">
                        <button type="button" className="button-link" onClick={() => stub(`Edit ${m.name}`)}>
                          Edit
                        </button>
                        {m.role !== "admin" ? (
                          <button type="button" className="button-link" onClick={() => stub(`Remove ${m.name}`)}>
                            Remove
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="planner-panel rset-panel">
            <h2 className="rset-h2">Email notifications</h2>
            <p className="rset-lead">Choose which events send email to team members with the right roles.</p>
            <ul className="rset-notif-list">
              <li>
                <label className="rset-toggle">
                  <input type="checkbox" checked={notif.newSubmission} onChange={() => toggleNotif("newSubmission")} />
                  <span>New application submitted</span>
                </label>
              </li>
              <li>
                <label className="rset-toggle">
                  <input type="checkbox" checked={notif.lorReceived} onChange={() => toggleNotif("lorReceived")} />
                  <span>LOR received or overdue reminder</span>
                </label>
              </li>
              <li>
                <label className="rset-toggle">
                  <input type="checkbox" checked={notif.deadlineSoon} onChange={() => toggleNotif("deadlineSoon")} />
                  <span>Listing deadline within 14 days</span>
                </label>
              </li>
              <li>
                <label className="rset-toggle">
                  <input type="checkbox" checked={notif.weeklyDigest} onChange={() => toggleNotif("weeklyDigest")} />
                  <span>Weekly digest (volume, pipeline)</span>
                </label>
              </li>
              <li>
                <label className="rset-toggle">
                  <input type="checkbox" checked={notif.committeeMessage} onChange={() => toggleNotif("committeeMessage")} />
                  <span>Committee announcements & system notices</span>
                </label>
              </li>
            </ul>
            <button type="button" className="button button-secondary" onClick={() => stub("Save notification preferences")}>
              Save preferences
            </button>
          </section>

          <section className="planner-panel rset-panel">
            <h2 className="rset-h2">Integrations & audit</h2>
            <p className="rset-lead">Technical hooks for SSO, exports, and compliance trails (placeholders).</p>
            <dl className="rset-dl">
              <div>
                <dt>API key</dt>
                <dd className="rset-api-row">
                  <code className="rset-code">atlas_live_••••••••••••••8f2a</code>
                  <button type="button" className="button button-secondary" onClick={() => stub("Rotate API key")}>
                    Rotate
                  </button>
                </dd>
              </div>
              <div>
                <dt>SSO / SAML</dt>
                <dd>
                  <span className="rset-muted">Not connected</span>{" "}
                  <button type="button" className="button-link" onClick={() => stub("Configure SSO")}>
                    Configure
                  </button>
                </dd>
              </div>
              <div>
                <dt>Audit log</dt>
                <dd>
                  <button type="button" className="button-link" onClick={() => stub("View audit log")}>
                    View change history
                  </button>
                  <span className="rset-muted"> — who edited listings, team, and settings</span>
                </dd>
              </div>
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
                  — U.S. programs commonly follow the CGS resolution: admitted students have until April 15 to respond to funded offers without penalty across member
                  institutions.
                </span>
              </li>
              <li>
                <strong>One application per cycle</strong>
                <span className="rset-muted"> — Enforce a single application to each program per admission cycle where your policy requires it.</span>
              </li>
            </ul>
          </section>

          <section className="planner-panel rset-panel">
            <h2 className="rset-h2">Related</h2>
            <ul className="rset-related">
              <li>
                <Link to="/application-details">Supplemental application postings (PDFs & notes)</Link>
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
    </>
  );
}

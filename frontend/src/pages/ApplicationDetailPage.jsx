import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import PageHero from "../components/PageHero";
import { fetchJson } from "../api/httpClient";
import { getMissingDocuments } from "../api/sprint7Api";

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

export default function ApplicationDetailPage() {
  const { appId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [docChecklist, setDocChecklist] = useState(null);

  useEffect(() => {
    if (!appId) return;
    setLoading(true);
    setError("");
    fetchJson(`/api/applications/${appId}`)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));

    getMissingDocuments(appId)
      .then(setDocChecklist)
      .catch(() => setDocChecklist(null));
  }, [appId]);

  function goToTimeline() {
    navigate(`/applications?tab=timeline&app=${appId}`);
  }

  function goToDocuments() {
    navigate(`/applications?tab=documents&app=${appId}`);
  }

  if (loading) {
    return (
      <>
        <PageHero eyebrow="Application" title="Program details" summary="Loading…" />
        <p className="applications-empty">Loading…</p>
      </>
    );
  }

  if (error || !data) {
    return (
      <>
        <PageHero eyebrow="Application" title="Program details" summary={error || "Not found"} />
        <p className="applications-empty">
          {error || "Application not found."} <Link to="/applications">Back to Applications</Link>
        </p>
      </>
    );
  }

  const { program, status, notes, documents_count, decision_outcome: decisionOutcome } = data;

  return (
    <>
      <PageHero
        eyebrow="Application"
        title={program?.name || "Program details"}
        summary={program ? [program.university, program.country].filter(Boolean).join(" · ") : ""}
      />

      <div className="application-detail">
        {decisionOutcome ? (
          <div className="application-decision-banner" role="status">
            <strong>Decision from the program:</strong> {formatDecisionOutcome(decisionOutcome)}
          </div>
        ) : null}
        <div className="application-detail-actions-bar">
          <button type="button" className="button" onClick={goToTimeline}>
            Timeline
          </button>
          <button type="button" className="button button-secondary" onClick={goToDocuments}>
            Documents {documents_count > 0 && `(${documents_count})`}
          </button>
          <Link to="/applications" className="application-detail-back-link">
            ← Back to Applications
          </Link>
        </div>

        <section className="application-detail-section">
          <h2 className="application-detail-heading">Program details</h2>
          <div className="application-detail-card">
            <dl className="application-detail-dl">
              <div>
                <dt>Program</dt>
                <dd>{program?.name || "—"}</dd>
              </div>
              <div>
                <dt>University</dt>
                <dd>{program?.university || "—"}</dd>
              </div>
              <div>
                <dt>Country</dt>
                <dd>{program?.country || "—"}</dd>
              </div>
              {program?.major && (
                <div>
                  <dt>Major</dt>
                  <dd>{program.major}</dd>
                </div>
              )}
              {program?.intake_term && (
                <div>
                  <dt>Intake term</dt>
                  <dd>{program.intake_term}</dd>
                </div>
              )}
              <div>
                <dt>Application status</dt>
                <dd>
                  <span className="pill pill-status" data-status={status}>
                    {formatStatus(status)}
                  </span>
                </dd>
              </div>
            </dl>
            {notes && (
              <div className="application-detail-notes">
                <p className="application-detail-notes-label">Notes</p>
                <p className="application-detail-notes-content">{notes}</p>
              </div>
            )}
          </div>
        </section>

        {docChecklist && docChecklist.items?.length > 0 && (
          <section className="application-detail-section">
            <h2 className="application-detail-heading">Required documents</h2>
            <div className="application-detail-card">
              {docChecklist.missing_count > 0 ? (
                <div className="doc-checklist-banner doc-checklist-banner-missing" role="status">
                  <strong>{docChecklist.missing_count} required document{docChecklist.missing_count === 1 ? "" : "s"} still missing.</strong>
                  {" Upload them from the Documents tab to complete this application."}
                </div>
              ) : (
                <div className="doc-checklist-banner doc-checklist-banner-complete" role="status">
                  <strong>All required documents are uploaded.</strong>
                </div>
              )}
              <ul className="doc-checklist-list">
                {docChecklist.items.map((item) => (
                  <li
                    key={item.key}
                    className="doc-checklist-item"
                    data-state={item.uploaded ? "uploaded" : item.required ? "missing" : "optional"}
                  >
                    <span className="doc-checklist-icon" aria-hidden="true">
                      {item.uploaded ? "✓" : item.required ? "!" : "○"}
                    </span>
                    <span className="doc-checklist-label">{item.label}</span>
                    {item.required && !item.uploaded && (
                      <span className="doc-checklist-tag doc-checklist-tag-required">Required</span>
                    )}
                    {item.uploaded && (
                      <span className="doc-checklist-tag doc-checklist-tag-uploaded">Uploaded</span>
                    )}
                  </li>
                ))}
              </ul>
              <button type="button" className="button button-secondary" onClick={goToDocuments}>
                Manage documents
              </button>
            </div>
          </section>
        )}
      </div>
    </>
  );
}

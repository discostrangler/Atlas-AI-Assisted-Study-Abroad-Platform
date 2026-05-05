import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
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

  useEffect(() => {
    if (!appId) return;
    setLoading(true);
    setError("");
    fetchJson(`/api/applications/${appId}`)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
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
  const listing = program?.listing_details || {};
  const programDescription = listing.programDescription || "";
  const questionsText = listing.questionsSectionText || "";
  const documentsText = listing.documentsSectionText || "";
  const deadlinesText = listing.deadlinesText || "";
  const contactEmail = listing.contactEmail || "";
  const websiteUrl = listing.websiteUrl || "";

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

        {programDescription ? (
          <section className="application-detail-section">
            <h2 className="application-detail-heading">About this program</h2>
            <div className="application-detail-card">
              <p className="application-detail-prose">{programDescription}</p>
              {(websiteUrl || contactEmail) && (
                <ul className="application-detail-meta-list">
                  {websiteUrl ? (
                    <li>
                      <strong>Website:</strong>{" "}
                      <a href={websiteUrl} target="_blank" rel="noreferrer">
                        {websiteUrl}
                      </a>
                    </li>
                  ) : null}
                  {contactEmail ? (
                    <li>
                      <strong>Contact:</strong>{" "}
                      <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
                    </li>
                  ) : null}
                </ul>
              )}
            </div>
          </section>
        ) : null}

        {deadlinesText ? (
          <section className="application-detail-section">
            <h2 className="application-detail-heading">Deadlines</h2>
            <div className="application-detail-card">
              <p className="application-detail-prose application-detail-prose--pre">
                {deadlinesText}
              </p>
            </div>
          </section>
        ) : null}

        {questionsText ? (
          <section className="application-detail-section">
            <h2 className="application-detail-heading">
              Program-specific questions
            </h2>
            <p className="application-detail-help">
              These prompts come directly from the program. Address each one in
              your application materials.
            </p>
            <div className="application-detail-card">
              <p className="application-detail-prose application-detail-prose--pre">
                {questionsText}
              </p>
            </div>
          </section>
        ) : null}

        {documentsText ? (
          <section className="application-detail-section">
            <h2 className="application-detail-heading">Required documents</h2>
            <p className="application-detail-help">
              Upload these on the Documents tab and confirm each requirement is
              attached before submitting.
            </p>
            <div className="application-detail-card">
              <p className="application-detail-prose application-detail-prose--pre">
                {documentsText}
              </p>
            </div>
          </section>
        ) : null}
      </div>
    </>
  );
}

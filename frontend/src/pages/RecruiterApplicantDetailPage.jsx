import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { patchRecruiterApplicationDecision } from "../api/recruiterApi";
import PageHero from "../components/PageHero";
import { RECRUITER_APPLICANT_DECISION_ACTIONS, RECRUITER_DEMO_ALERT_SUFFIX } from "../data/recruiterApplicationActions";
import { getApplicantFile } from "../data/recruiterApplicantFile";
import { INBOX_STATUS_LABELS } from "../data/recruiterMockInbox";
import { decisionToInboxStatus, resolveBackendApplicationId } from "../utils/recruiterApplicationId";

function statusBadgeClass(status) {
  const map = {
    submitted: "rad-badge rad-badge--submitted",
    under_review: "rad-badge rad-badge--review",
    offer: "rad-badge rad-badge--offer",
    waitlist: "rad-badge rad-badge--waitlist",
    reject: "rad-badge rad-badge--reject",
  };
  return map[status] || "rad-badge";
}

function DecisionBar({ onDecision, busy }) {
  return (
    <div className="rad-decision-bar">
      <p className="rad-decision-label">Final decision</p>
      <div className="rad-decision-actions">
        {RECRUITER_APPLICANT_DECISION_ACTIONS.map((a) => (
          <button
            key={a.id}
            type="button"
            className={a.buttonClassName}
            disabled={busy}
            onClick={() => onDecision(a.id)}
          >
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function RecruiterApplicantDetailPage() {
  const { applicationId } = useParams();
  const file = getApplicantFile(applicationId);
  const [inboxStatus, setInboxStatus] = useState(null);
  const [decisionBusy, setDecisionBusy] = useState(false);

  const backendApplicationId = useMemo(() => {
    if (!file) return null;
    return resolveBackendApplicationId(applicationId, file.summary.backendApplicationId);
  }, [applicationId, file]);

  if (!file) {
    return (
      <>
        <PageHero
          eyebrow="Recruiter"
          title="Application not found"
          summary="This ID is not in the mock dataset. Try an application from the inbox (e.g. app-4821). Legacy link sample-001 maps to app-4821."
        />
        <p className="rad-foot">
          <Link to="/inbox">← Back to applications inbox</Link>
        </p>
      </>
    );
  }

  const row = file.summary;
  const displayStatus = inboxStatus ?? row.status;
  const displayStatusLabel = INBOX_STATUS_LABELS[displayStatus] ?? file.statusLabel;

  async function onDecision(actionId) {
    const label =
      RECRUITER_APPLICANT_DECISION_ACTIONS.find((a) => a.id === actionId)?.label ?? actionId;
    if (backendApplicationId == null) {
      window.alert(
        `${label}: no backend application id for this row — set backendApplicationId on the mock row or use app-<id> matching tracking.Application.id. (${RECRUITER_DEMO_ALERT_SUFFIX})`,
      );
      return;
    }
    setDecisionBusy(true);
    try {
      const res = await patchRecruiterApplicationDecision(backendApplicationId, actionId);
      const next = decisionToInboxStatus(res.decision_outcome);
      if (next) setInboxStatus(next);
    } catch (e) {
      window.alert(e?.message || String(e));
    } finally {
      setDecisionBusy(false);
    }
  }

  return (
    <>
      <nav className="rad-breadcrumb" aria-label="Breadcrumb">
        <Link to="/inbox">Applications inbox</Link>
        <span className="rad-breadcrumb-sep">›</span>
        <span>{row.name}</span>
      </nav>

      <header className="rad-header">
        <div>
          <h1 className="rad-title">{row.name}</h1>
          <p className="rad-meta">
            {row.id} · {row.program} · {row.roundLabel ?? "—"}
          </p>
          <p className="rad-meta">
            Submitted {row.submittedAt} · Citizenship {file.citizenship}
          </p>
        </div>
        <div className="rad-header-badges">
          <span className={statusBadgeClass(row.status)}>{file.statusLabel}</span>
          <span className="rad-pill">Completeness {row.completenessPct}%</span>
        </div>
      </header>

      <div className="rad-grid">
        <div className="rad-main">
          <section className="planner-panel rad-panel">
            <h2 className="rad-h2">Profile</h2>
            <dl className="rad-dl">
              <div>
                <dt>Email</dt>
                <dd>{file.email}</dd>
              </div>
              <div>
                <dt>Prior degree</dt>
                <dd>{file.priorDegree}</dd>
              </div>
              <div>
                <dt>Prior institution</dt>
                <dd>{row.priorSchool}</dd>
              </div>
            </dl>
          </section>

          <section className="planner-panel rad-panel">
            <h2 className="rad-h2">Academic record</h2>
            <dl className="rad-dl">
              <div>
                <dt>Undergraduate GPA</dt>
                <dd>{file.undergradGpa}</dd>
              </div>
              <div>
                <dt>Class rank / standing</dt>
                <dd>{file.classRank}</dd>
              </div>
            </dl>
          </section>

          <section className="planner-panel rad-panel">
            <h2 className="rad-h2">Test scores</h2>
            <div className="rad-tests">
              <div className="rad-test-block">
                <h3 className="rad-h3">GRE General</h3>
                <p className="rad-muted">{file.greNote}</p>
                <p>
                  V {file.gre.verbal} · Q {file.gre.quant} · AW {file.gre.writing}
                </p>
              </div>
              <div className="rad-test-block">
                <h3 className="rad-h3">English proficiency</h3>
                <p>TOEFL iBT {file.toefl}</p>
                {file.ielts != null ? <p>IELTS Academic {file.ielts}</p> : null}
              </div>
            </div>
          </section>

          <section className="planner-panel rad-panel">
            <h2 className="rad-h2">Documents</h2>
            <p className="rad-muted">Inline viewer would mount here; links are placeholders.</p>
            <ul className="rad-doc-list">
              {file.documents.map((d) => (
                <li key={d.id} className="rad-doc-row">
                  <span className="rad-doc-name">{d.label}</span>
                  {d.required ? <span className="rad-mini">Required</span> : <span className="rad-mini rad-mini--opt">Optional</span>}
                  {d.status === "uploaded" ? (
                    <button type="button" className="button button-secondary rad-btn-small">
                      {d.id === "sop" ? "Open preview" : "Download"}
                    </button>
                  ) : (
                    <span className="rad-missing">Missing</span>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section className="planner-panel rad-panel">
            <h2 className="rad-h2">Letters of recommendation</h2>
            <ul className="rad-lor-list">
              {file.lors.map((lor) => (
                <li key={lor.id} className="rad-lor-item">
                  <div>
                    <p className="rad-lor-name">{lor.name}</p>
                    <p className="rad-muted">{lor.affiliation}</p>
                  </div>
                  <div className="rad-lor-status">
                    {lor.status === "received" ? (
                      <>
                        <span className="rad-lor-ok">Received</span>
                        <span className="rad-muted">{lor.submittedAt}</span>
                      </>
                    ) : (
                      <span className="rad-lor-pending">Pending</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="planner-panel rad-panel">
            <h2 className="rad-h2">Program questions & responses</h2>
            <ul className="rad-q-list">
              {file.questions.map((q) => (
                <li key={q.key} className="rad-q-item">
                  <div className="rad-q-head">
                    <span className="rad-q-label">{q.label}</span>
                    <span className="rad-mini">{q.type}</span>
                    {q.required ? <span className="rad-mini">Required</span> : <span className="rad-mini rad-mini--opt">Optional</span>}
                  </div>
                  <p className="rad-q-answer">{q.answer}</p>
                </li>
              ))}
            </ul>
          </section>

          <DecisionBar onDecision={onDecision} busy={decisionBusy} />
          <p className="rad-muted" style={{ marginTop: "0.75rem" }}>
            On success, the tracking application moves to status <code>decision</code> and the outcome appears on the student
            Applications page.
          </p>
        </div>

        <aside className="rad-aside">
          <section className="planner-panel rad-panel rad-sticky">
            <h2 className="rad-h2">Rubric score</h2>
            <p className="rad-muted">Weighted breakdown (out of 10)</p>
            {file.rubricTotal != null ? (
              <p className="rad-total">
                Total <strong>{file.rubricTotal.toFixed(1)}</strong> / 10
              </p>
            ) : (
              <p className="rad-muted">Not scored yet</p>
            )}
            <ul className="rad-rubric-list">
              {file.rubricRows.map((r) => (
                <li key={r.key} className="rad-rubric-row">
                  <span className="rad-rubric-label">{r.label}</span>
                  <span className="rad-rubric-w">{r.weightPct}%</span>
                  <span className="rad-rubric-s">{r.score != null ? r.score.toFixed(1) : "—"}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="planner-panel rad-panel">
            <h2 className="rad-h2">Reviewers</h2>
            <ul className="rad-readers">
              {file.assignedReaders.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </section>

          <section className="planner-panel rad-panel">
            <h2 className="rad-h2">Internal notes</h2>
            <textarea className="rad-notes" readOnly rows={5} placeholder={file.internalNotesPlaceholder} defaultValue="" />
          </section>
        </aside>
      </div>

      <p className="rad-foot">
        <Link to="/inbox">← Back to applications inbox</Link>
      </p>
    </>
  );
}

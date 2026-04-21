import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  fetchApplicationRubric,
  fetchRecruiterApplicationDetail,
  patchRecruiterApplication,
  patchRecruiterApplicationDecision,
  putApplicationRubric,
} from "../api/recruiterApi";
import PageHero from "../components/PageHero";
import { RECRUITER_APPLICANT_DECISION_ACTIONS } from "../data/recruiterApplicationActions";
import { buildApplicantFileFromBackend } from "../data/recruiterApplicantFile";
import { INBOX_STATUS_LABELS } from "../data/recruiterInboxUi";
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
  const [inboxStatus, setInboxStatus] = useState(null);
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [backendDetail, setBackendDetail] = useState(null);
  const [backendState, setBackendState] = useState("idle");
  const [backendError, setBackendError] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [notesBusy, setNotesBusy] = useState(false);
  const [reviewerEmailDraft, setReviewerEmailDraft] = useState("");
  const [reviewerBusy, setReviewerBusy] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [rubricRowsLive, setRubricRowsLive] = useState(null);
  const [rubricBusy, setRubricBusy] = useState(false);
  const [rubricLoading, setRubricLoading] = useState(false);
  const [rubricError, setRubricError] = useState("");

  const backendApplicationId = useMemo(
    () => resolveBackendApplicationId(applicationId, null),
    [applicationId],
  );

  useEffect(() => {
    let active = true;
    if (backendApplicationId == null) {
      setBackendDetail(null);
      setBackendState("idle");
      setRubricRowsLive(null);
      return undefined;
    }
    async function refresh() {
      setBackendState("loading");
      setBackendError("");
      setRubricLoading(true);
      setRubricError("");
      try {
        const [detail, rubric] = await Promise.all([
          fetchRecruiterApplicationDetail(backendApplicationId),
          fetchApplicationRubric(backendApplicationId).catch((err) => {
            setRubricError(err?.message || "Failed to load rubric");
            return null;
          }),
        ]);
        if (!active) return;
        setBackendDetail(detail);
        setNotesDraft(detail.internal_notes || "");
        setBackendState("ready");
        if (rubric && Array.isArray(rubric.rows)) {
          setRubricRowsLive({
            rows: rubric.rows,
            currentReviewerUserId: rubric.current_reviewer_user_id ?? null,
          });
        }
      } catch (err) {
        if (!active) return;
        setBackendError(err?.message || "Failed to load application detail");
        setBackendState("error");
      } finally {
        if (active) setRubricLoading(false);
      }
    }
    refresh();
    return () => {
      active = false;
    };
  }, [backendApplicationId]);

  const file = useMemo(() => {
    if (backendDetail) return buildApplicantFileFromBackend(backendDetail);
    return null;
  }, [backendDetail]);

  /**
   * Rubric draft rows shown in the sidebar. Seeded from:
   *  1. Live rows keyed by the current reviewer (if any)
   *  2. Otherwise the applicant-file default criteria (empty scores)
   * Local edits update `rubricLocal` via setRubricScore / setRubricWeight.
   *
   * IMPORTANT: This and the hooks below MUST run on every render to keep the
   * hook order stable (React crashes with "Rendered more hooks than during the
   * previous render" if they sit after the `if (!file)` early-return).
   */
  const rubricDraft = useMemo(() => {
    const currentReviewerId = rubricRowsLive?.currentReviewerUserId ?? null;
    const myLiveRows = (rubricRowsLive?.rows || []).filter(
      (r) => r.reviewer?.id === currentReviewerId && currentReviewerId != null,
    );
    if (myLiveRows.length > 0) {
      return myLiveRows.map((r) => ({
        key: r.key,
        label: r.label || r.key,
        weight_pct: r.weight_pct,
        score: r.score == null ? "" : String(r.score),
      }));
    }
    return (file?.rubricRows || []).map((r) => ({
      key: r.key,
      label: r.label,
      weight_pct: r.weightPct,
      score: "",
    }));
  }, [rubricRowsLive, file?.rubricRows]);

  const [rubricLocal, setRubricLocal] = useState(null);

  useEffect(() => {
    setRubricLocal(rubricDraft);
  }, [rubricDraft]);

  const rubricEffective = rubricLocal ?? rubricDraft;

  const rubricTotalWeighted = useMemo(() => {
    const rows = rubricEffective;
    let weightedSum = 0;
    let weightSum = 0;
    for (const r of rows) {
      const s = r.score === "" || r.score == null ? null : Number(r.score);
      const w = Number(r.weight_pct);
      if (s == null || !Number.isFinite(s) || !Number.isFinite(w)) continue;
      weightedSum += s * w;
      weightSum += w;
    }
    return weightSum > 0 ? weightedSum / weightSum : null;
  }, [rubricEffective]);

  if (!file) {
    const loading = backendApplicationId != null && backendState === "loading";
    return (
      <>
        <PageHero
          eyebrow="Recruiter"
          title={loading ? "Loading application…" : "Application not found"}
          summary={
            loading
              ? "Fetching this application from Supabase."
              : backendError
                ? `Backend error: ${backendError}`
                : "Open an application from the inbox to load it; the URL id did not resolve to a backend application."
          }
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
      window.alert(`${label}: no backend application id resolved for this URL.`);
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

  async function onSaveNotes() {
    if (backendApplicationId == null) {
      window.alert("Internal notes require a backend application id.");
      return;
    }
    setNotesBusy(true);
    try {
      const res = await patchRecruiterApplication(backendApplicationId, {
        internal_notes: notesDraft,
      });
      setBackendDetail((prev) => (prev ? { ...prev, ...res } : res));
    } catch (e) {
      window.alert(e?.message || String(e));
    } finally {
      setNotesBusy(false);
    }
  }

  async function onAssignReviewer() {
    if (backendApplicationId == null) {
      window.alert("Reviewer assignment requires a backend application id.");
      return;
    }
    setReviewerBusy(true);
    try {
      const res = await patchRecruiterApplication(backendApplicationId, {
        reviewer_email: reviewerEmailDraft,
      });
      setBackendDetail((prev) => (prev ? { ...prev, ...res } : res));
      setReviewerEmailDraft("");
    } catch (e) {
      window.alert(e?.message || String(e));
    } finally {
      setReviewerBusy(false);
    }
  }

  async function onClearReviewer() {
    if (backendApplicationId == null) return;
    setReviewerBusy(true);
    try {
      const res = await patchRecruiterApplication(backendApplicationId, {
        reviewer_user_id: null,
      });
      setBackendDetail((prev) => (prev ? { ...prev, ...res } : res));
    } catch (e) {
      window.alert(e?.message || String(e));
    } finally {
      setReviewerBusy(false);
    }
  }

  async function onMarkUnderReview() {
    if (backendApplicationId == null) return;
    setStatusBusy(true);
    try {
      const res = await patchRecruiterApplication(backendApplicationId, {
        status: "under_review",
      });
      setBackendDetail((prev) => (prev ? { ...prev, ...res } : res));
      setInboxStatus("under_review");
    } catch (e) {
      window.alert(e?.message || String(e));
    } finally {
      setStatusBusy(false);
    }
  }

  const liveReviewer = backendDetail?.reviewer || null;
  const liveStatus = backendDetail?.status || null;

  function setRubricScore(idx, value) {
    setRubricLocal((prev) => {
      const base = prev ?? rubricDraft;
      const copy = base.map((r, i) => (i === idx ? { ...r, score: value } : r));
      return copy;
    });
  }

  function setRubricWeight(idx, value) {
    setRubricLocal((prev) => {
      const base = prev ?? rubricDraft;
      const copy = base.map((r, i) => (i === idx ? { ...r, weight_pct: value } : r));
      return copy;
    });
  }

  async function onSaveRubric() {
    if (backendApplicationId == null) {
      window.alert("Rubric saving requires a backend application id.");
      return;
    }
    const rows = rubricEffective.map((r) => {
      const rawScore = r.score;
      const scoreNum =
        rawScore === "" || rawScore == null ? null : Number(rawScore);
      return {
        key: r.key,
        label: r.label || r.key,
        weight_pct: Math.max(0, Math.min(100, Math.round(Number(r.weight_pct) || 0))),
        score: Number.isFinite(scoreNum) ? scoreNum : null,
      };
    });
    setRubricBusy(true);
    try {
      const res = await putApplicationRubric(backendApplicationId, rows);
      setRubricRowsLive({
        rows: res.rows || [],
        currentReviewerUserId: res.current_reviewer_user_id ?? null,
      });
      setRubricLocal(null);
    } catch (e) {
      window.alert(e?.message || String(e));
    } finally {
      setRubricBusy(false);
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
          <span className={statusBadgeClass(displayStatus)}>{displayStatusLabel}</span>
          <span className="rad-pill">Completeness {row.completenessPct}%</span>
          {backendApplicationId != null ? (
            <span className="rad-pill" title={`Backend Application #${backendApplicationId}`}>
              Live #{backendApplicationId}
            </span>
          ) : null}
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
                <dd>{row.priorSchool || "—"}</dd>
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
            <p className="rad-muted">Weighted breakdown (out of 10, per reviewer).</p>
            {rubricTotalWeighted != null ? (
              <p className="rad-total">
                Your weighted total <strong>{rubricTotalWeighted.toFixed(2)}</strong> / 10
              </p>
            ) : (
              <p className="rad-muted">Not scored yet</p>
            )}
            {rubricLoading ? <p className="rad-muted">Loading rubric…</p> : null}
            {rubricError ? <p className="rad-muted" style={{ color: "var(--danger, #b91c1c)" }}>{rubricError}</p> : null}
            <ul className="rad-rubric-list">
              {rubricEffective.map((r, idx) => (
                <li key={r.key} className="rad-rubric-row">
                  <span className="rad-rubric-label">{r.label}</span>
                  <label className="rad-rubric-w" aria-label={`Weight for ${r.label}`}>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      className="rad-input rad-input--mini"
                      value={r.weight_pct ?? 0}
                      onChange={(e) => setRubricWeight(idx, e.target.value)}
                      disabled={backendApplicationId == null || rubricBusy}
                    />
                    %
                  </label>
                  <label className="rad-rubric-s" aria-label={`Score for ${r.label}`}>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.1}
                      className="rad-input rad-input--mini"
                      placeholder="—"
                      value={r.score ?? ""}
                      onChange={(e) => setRubricScore(idx, e.target.value)}
                      disabled={backendApplicationId == null || rubricBusy}
                    />
                  </label>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="button rad-btn-small"
              onClick={onSaveRubric}
              disabled={backendApplicationId == null || rubricBusy}
              style={{ marginTop: "0.5rem" }}
            >
              {rubricBusy ? "Saving…" : "Save my rubric"}
            </button>
            {backendApplicationId == null ? (
              <p className="rad-muted" style={{ marginTop: "0.5rem" }}>
                Demo row — scores persist only after this links to a backend application.
              </p>
            ) : (
              <p className="rad-muted" style={{ marginTop: "0.5rem" }}>
                Weights and scores are stored per reviewer (you). Other reviewers' rows are preserved.
              </p>
            )}
          </section>

          <section className="planner-panel rad-panel">
            <h2 className="rad-h2">Reviewer</h2>
            {backendApplicationId == null ? (
              <p className="rad-muted">
                Demo row — reviewer assignment becomes live once this links to a backend application.
              </p>
            ) : (
              <>
                {liveReviewer ? (
                  <div className="rad-reviewer-current">
                    <p className="rad-reviewer-name">
                      <strong>{liveReviewer.full_name || "(no name)"}</strong>
                    </p>
                    <p className="rad-muted">{liveReviewer.email}</p>
                    <button
                      type="button"
                      className="button button-secondary rad-btn-small"
                      onClick={onClearReviewer}
                      disabled={reviewerBusy}
                    >
                      {reviewerBusy ? "Saving…" : "Clear reviewer"}
                    </button>
                  </div>
                ) : (
                  <p className="rad-muted">No reviewer assigned.</p>
                )}
                <label className="rad-reviewer-assign">
                  <span className="rad-mini">Assign by email</span>
                  <input
                    type="email"
                    className="rad-input"
                    placeholder="reviewer@school.edu"
                    value={reviewerEmailDraft}
                    onChange={(e) => setReviewerEmailDraft(e.target.value)}
                    disabled={reviewerBusy}
                  />
                </label>
                <button
                  type="button"
                  className="button rad-btn-small"
                  onClick={onAssignReviewer}
                  disabled={reviewerBusy || !reviewerEmailDraft.trim()}
                >
                  {reviewerBusy ? "Saving…" : "Assign reviewer"}
                </button>
                <p className="rad-muted" style={{ marginTop: "0.5rem" }}>
                  Reviewer must already have an active Atlas account (recruiter or admin).
                </p>
              </>
            )}
          </section>

          <section className="planner-panel rad-panel">
            <h2 className="rad-h2">Status</h2>
            <p className="rad-muted" style={{ marginBottom: "0.5rem" }}>
              Backend status: <code>{liveStatus || "—"}</code>
            </p>
            {backendApplicationId != null && liveStatus !== "under_review" && liveStatus !== "decision" ? (
              <button
                type="button"
                className="button button-secondary rad-btn-small"
                onClick={onMarkUnderReview}
                disabled={statusBusy}
              >
                {statusBusy ? "Saving…" : "Mark under review"}
              </button>
            ) : null}
          </section>

          <section className="planner-panel rad-panel">
            <h2 className="rad-h2">Internal notes</h2>
            <p className="rad-muted" style={{ marginBottom: "0.5rem" }}>
              Private to recruiter/admin; never shown to the applicant.
            </p>
            <textarea
              className="rad-notes"
              rows={6}
              placeholder={file.internalNotesPlaceholder}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              disabled={backendApplicationId == null || backendState === "loading"}
            />
            <button
              type="button"
              className="button rad-btn-small"
              onClick={onSaveNotes}
              disabled={notesBusy || backendApplicationId == null}
              style={{ marginTop: "0.5rem" }}
            >
              {notesBusy ? "Saving…" : "Save notes"}
            </button>
            {backendApplicationId == null ? (
              <p className="rad-muted" style={{ marginTop: "0.5rem" }}>
                Demo row — notes persist only after this links to a live backend application.
              </p>
            ) : null}
          </section>
        </aside>
      </div>

      <p className="rad-foot">
        <Link to="/inbox">← Back to applications inbox</Link>
      </p>
    </>
  );
}

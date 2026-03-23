import { startTransition, useEffect, useState } from "react";
import PageHero from "../components/PageHero";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

async function fetchJson(path, options) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`;
    try {
      const payload = await response.json();
      if (payload?.detail) {
        detail = payload.detail;
      }
    } catch {}
    throw new Error(detail);
  }

  return response.json();
}

export default function PlanningPage() {
  const [overview, setOverview] = useState(null);
  const [selectedApplicationId, setSelectedApplicationId] = useState("");
  const [selectedPace, setSelectedPace] = useState("balanced");
  const [plan, setPlan] = useState(null);
  const [overviewState, setOverviewState] = useState("loading");
  const [planState, setPlanState] = useState("idle");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let isCancelled = false;

    async function loadOverview() {
      setOverviewState("loading");
      setErrorMessage("");

      try {
        const data = await fetchJson("/api/planning/overview");
        if (isCancelled) {
          return;
        }

        setOverview(data);
        setOverviewState("ready");

        if (data.applications.length > 0) {
          startTransition(() => {
            setSelectedApplicationId(data.applications[0].id);
          });
        }
      } catch (error) {
        if (!isCancelled) {
          setOverviewState("error");
          setErrorMessage(error.message);
        }
      }
    }

    loadOverview();

    return () => {
      isCancelled = true;
    };
  }, []);

  const selectedApplication = overview?.applications.find((application) => application.id === selectedApplicationId) || null;

  async function handleGeneratePlan() {
    if (!selectedApplicationId) {
      return;
    }

    setPlanState("loading");
    setErrorMessage("");

    try {
      const data = await fetchJson("/api/planning/generate", {
        method: "POST",
        body: JSON.stringify({
          application_id: selectedApplicationId,
          pace: selectedPace,
        }),
      });
      setPlan(data);
      setPlanState("ready");
    } catch (error) {
      setPlanState("error");
      setErrorMessage(error.message);
    }
  }

  const exportUrl = selectedApplicationId
    ? `${API_BASE_URL}/api/planning/export.ics?application_id=${selectedApplicationId}&pace=${selectedPace}`
    : "#";
  const plannerBackend = overview?.planner_backend;

  return (
    <>
      <PageHero
        eyebrow="Planning Assistant"
        title="Build an application plan from live requirement data"
        summary="Review university requirements and deadlines, generate an AI-backed plan for the selected application, and export the resulting milestones to iCal."
        actions={[
          { label: "Generate AI plan", href: "#plan-canvas", variant: "button" },
          { label: "Open shortlist", href: "/shortlist", variant: "button button-secondary" },
        ]}
      />

      {overview?.student_profile ? (
        <section className="planner-profile">
          <div>
            <p className="planner-label">Profile context</p>
            <h2>{overview.student_profile.name}</h2>
            <p className="planner-muted">
              Target term {overview.student_profile.target_term} with a {overview.student_profile.pacing_preference} pacing default and
              a budget of ${overview.student_profile.budget_usd.toLocaleString()}.
            </p>
          </div>

          <div className="pill-row">
            {plannerBackend ? (
              <span className={plannerBackend.configured ? "pill" : "pill pill-alert"}>
                {plannerBackend.configured ? `AI ready: ${plannerBackend.model}` : "AI not configured"}
              </span>
            ) : null}
            <span className="pill">{overview.student_profile.career_goal}</span>
            {overview.student_profile.priority_countries.map((country) => (
              <span key={country} className="pill pill-muted">
                {country}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {errorMessage ? <section className="planner-banner planner-banner-error">{errorMessage}</section> : null}

      {plannerBackend && !plannerBackend.configured ? (
        <section className="planner-banner">
          Set `GEMINI_API_KEY` and restart the FastAPI server to enable real AI plan generation. Current target model is{" "}
          <strong>{plannerBackend.model}</strong>.
        </section>
      ) : null}

      {overviewState === "loading" ? <section className="planner-banner">Loading planning workspace...</section> : null}

      {selectedApplication ? (
        <div className="planner-grid">
          <section className="planner-panel">
            <div className="planner-panel-header">
              <div>
                <p className="planner-label">Applications</p>
                <h2>Select an application</h2>
              </div>
              <span className="planner-muted">{overview.applications.length} tracked programs</span>
            </div>

            <div className="application-switcher">
              {overview.applications.map((application) => (
                <button
                  key={application.id}
                  type="button"
                  className={application.id === selectedApplicationId ? "application-card active" : "application-card"}
                  onClick={() => {
                    startTransition(() => {
                      setSelectedApplicationId(application.id);
                      setPlan(null);
                      setPlanState("idle");
                    });
                  }}
                >
                  <p className="application-title">{application.program_label}</p>
                  <p className="planner-muted">
                    {application.program.country} · {application.program.intake_term}
                  </p>
                  <div className="pill-row">
                    <span className="pill">{application.status}</span>
                    <span className="pill pill-deadline" title={application.application_deadline_badge}>
                      {application.application_deadline_display}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className="planner-panel">
            <div className="planner-panel-header">
              <div>
                <p className="planner-label">University data</p>
                <h2>{selectedApplication.program_label}</h2>
              </div>
              <div className="planner-meta">
                <span className="planner-source">{selectedApplication.requirements_source.label}</span>
                <span className="planner-muted">Checked {selectedApplication.requirements_source.last_checked}</span>
              </div>
            </div>

            <div className="stats-grid">
              <article className="stat-card">
                <span className="stat-value">{selectedApplication.outstanding_requirements}</span>
                <span className="stat-label">Outstanding requirements</span>
              </article>
              <article className="stat-card">
                <span className="stat-value">{selectedApplication.completed_requirements}</span>
                <span className="stat-label">Completed requirements</span>
              </article>
              <article className="stat-card">
                <span className="stat-value">{selectedApplication.application_deadline_display}</span>
                <span className="stat-label">Application deadline</span>
              </article>
            </div>

            <div className="planner-columns">
              <div>
                <div className="planner-subheader">
                  <h3>Requirements</h3>
                  <span className="planner-muted">Fetched from university data</span>
                </div>
                <div className="requirements-list">
                  {selectedApplication.requirements.map((requirement) => (
                    <article key={requirement.id} className="requirement-row">
                      <div className="requirement-copy">
                        <div className="requirement-heading">
                          <h4>{requirement.label}</h4>
                          <span className="status-chip" data-tone={requirement.status}>
                            {requirement.status.replaceAll("_", " ")}
                          </span>
                        </div>
                        <p>{requirement.notes}</p>
                      </div>
                      <div className="requirement-meta">
                        <span className="pill pill-muted">{requirement.category}</span>
                        <span className="pill pill-deadline-date" data-tone={requirement.deadline_state} title={requirement.deadline_badge}>
                          {requirement.deadline_display}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              </div>

              <div>
                <div className="planner-subheader">
                  <h3>Deadlines</h3>
                  <span className="planner-muted">Unified view across milestones</span>
                </div>
                <div className="deadline-list">
                  {selectedApplication.deadline_events.map((event) => (
                    <article key={event.id} className="deadline-item">
                      <div>
                        <p className="deadline-title">{event.title}</p>
                        <p className="planner-muted">
                          {event.category} · {event.source}
                        </p>
                      </div>
                      <div className="deadline-meta">
                        <strong>{event.date_display}</strong>
                        <span className="status-chip" data-tone={event.state}>
                          {event.badge}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="planner-panel planner-panel-wide" id="plan-canvas">
            <div className="planner-panel-header">
              <div>
                <p className="planner-label">Generate plan</p>
                <h2>AI-assisted milestone plan</h2>
              </div>
              <div className="planner-actions">
                <a className="button button-secondary" href={exportUrl}>
                  Export to iCal
                </a>
                <button
                  type="button"
                  className="button"
                  onClick={handleGeneratePlan}
                  disabled={planState === "loading" || plannerBackend?.configured === false}
                >
                  {planState === "loading" ? "Generating..." : "Generate plan"}
                </button>
              </div>
            </div>

            <div className="pace-picker" role="radiogroup" aria-label="Planning pace">
              {overview.pace_options.map((pace) => (
                <button
                  key={pace.key}
                  type="button"
                  className={pace.key === selectedPace ? "pace-option active" : "pace-option"}
                  onClick={() => setSelectedPace(pace.key)}
                >
                  <strong>{pace.label}</strong>
                  <span>{pace.description}</span>
                </button>
              ))}
            </div>

            {plan ? (
              <div className="plan-output">
                <div className="plan-summary">
                  <div>
                    <p className="planner-label">Generated summary</p>
                    <h3>{plan.summary}</h3>
                    <p className="planner-muted planner-plan-meta">
                      {plan.planner_backend.provider} · {plan.planner_backend.model} · {plan.planner_backend.cache_hit ? "cached result" : "fresh generation"}
                    </p>
                  </div>
                  <span className="pill">{plan.pace.label}</span>
                </div>

                <div className="planner-columns">
                  <div>
                    <div className="planner-subheader">
                      <h3>Plan timeline</h3>
                      <span className="planner-muted">{plan.plan_items.length} scheduled actions</span>
                    </div>
                    <div className="timeline-list">
                      {plan.plan_items.map((item) => (
                        <article key={item.id} className="timeline-item">
                          <div className="timeline-date">
                            <strong>{item.planned_date_display}</strong>
                            <span className="status-chip" data-tone={item.state}>
                              {item.state}
                            </span>
                          </div>
                          <div className="timeline-copy">
                            <h4>{item.title}</h4>
                            <p>{item.note}</p>
                            <span className="planner-muted">{item.deadline_reference}</span>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="planner-subheader">
                      <h3>Why this plan</h3>
                      <span className="planner-muted">AI reasoning with backend guardrails</span>
                    </div>
                    <div className="reason-list">
                      {plan.reasoning.map((reason) => (
                        <article key={reason} className="reason-card">
                          <p>{reason}</p>
                        </article>
                      ))}
                      {plan.logic_summary?.map((reason) => (
                        <article key={reason} className="reason-card reason-card-muted">
                          <p>{reason}</p>
                        </article>
                      ))}
                      {plan.risk_assessment?.map((risk) => (
                        <article key={risk} className="reason-card reason-card-risk">
                          <p>{risk}</p>
                        </article>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="planner-empty">
                <h3>No plan generated yet</h3>
                <p>Pick an application and pace, then generate a plan to create milestone dates and export them to iCal.</p>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </>
  );
}

import { startTransition, useEffect, useRef, useState } from "react";
import PageHero from "../components/PageHero";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";
const PLAN_CATEGORIES = ["Planning", "Recommendation", "Writing", "Testing", "Academic", "Application", "Submission"];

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

function formatDateDisplay(value) {
  if (!value) {
    return "No date";
  }
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function deadlineTone(value) {
  if (!value) {
    return "scheduled";
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${value}T00:00:00`);
  const deltaDays = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (deltaDays < 0) {
    return "overdue";
  }
  if (deltaDays <= 7) {
    return "urgent";
  }
  if (deltaDays <= 21) {
    return "upcoming";
  }
  return "scheduled";
}

function hydratePlanItems(items) {
  return (items || []).map((item, index) => ({
    ...item,
    id: item.id || `plan-item-${index + 1}`,
    category: PLAN_CATEGORIES.includes(item.category) ? item.category : "Planning",
    planned_date: item.planned_date || new Date().toISOString().slice(0, 10),
    planned_date_display: formatDateDisplay(item.planned_date),
    state: deadlineTone(item.planned_date),
    title: item.title || `Planned action ${index + 1}`,
    note: item.note || "",
    deadline_reference: item.deadline_reference || "Custom timeline",
  }));
}

function sortPlanItems(items) {
  return [...items].sort((left, right) => {
    const leftDate = left.planned_date || "";
    const rightDate = right.planned_date || "";
    if (leftDate === rightDate) {
      return left.title.localeCompare(right.title);
    }
    return leftDate.localeCompare(rightDate);
  });
}

function buildCustomPlanItem(applicationDeadline) {
  const plannedDate = applicationDeadline || new Date().toISOString().slice(0, 10);
  return {
    id: `custom-${Date.now()}`,
    title: "Custom follow-up",
    category: "Planning",
    planned_date: plannedDate,
    planned_date_display: formatDateDisplay(plannedDate),
    state: deadlineTone(plannedDate),
    deadline_reference: "Custom plan item",
    note: "Add your own follow-up, reminder, or contingency step here.",
    rationale: "Manually added after reviewing the generated plan.",
    related_requirement_ids: [],
    dependency_ids: [],
  };
}

function buildAssistantIntro(plan) {
  const sections = [
    plan?.summary ? `Plan summary: ${plan.summary}` : "",
    ...(plan?.reasoning || []),
    ...((plan?.logic_summary || []).map((reason) => `Guardrail: ${reason}`)),
    ...((plan?.risk_assessment || []).map((risk) => `Risk: ${risk}`)),
  ].filter(Boolean);

  return sections.join("\n\n");
}

function applyAssistantPlanChanges(items, changes) {
  let nextItems = [...items];

  (changes || []).forEach((change) => {
    if (change.action === "remove") {
      nextItems = nextItems.filter((item) => item.id !== change.target_item_id);
      return;
    }

    if (change.action === "update") {
      nextItems = nextItems.map((item) => {
        if (item.id !== change.target_item_id) {
          return item;
        }

        const updated = {
          ...item,
          ...(change.title ? { title: change.title } : {}),
          ...(change.category ? { category: change.category } : {}),
          ...(change.planned_date ? { planned_date: change.planned_date } : {}),
          ...(change.note ? { note: change.note } : {}),
          ...(change.deadline_reference ? { deadline_reference: change.deadline_reference } : {}),
          ...(change.rationale ? { rationale: change.rationale } : {}),
        };
        updated.planned_date_display = formatDateDisplay(updated.planned_date);
        updated.state = deadlineTone(updated.planned_date);
        return updated;
      });
      return;
    }

    if (change.action === "add") {
      const added = hydratePlanItems([
        {
          id: change.target_item_id,
          title: change.title,
          category: change.category,
          planned_date: change.planned_date,
          note: change.note,
          deadline_reference: change.deadline_reference,
          rationale: change.rationale,
        },
      ])[0];
      nextItems.push(added);
    }
  });

  return nextItems;
}

function escapeIcal(value) {
  return String(value || "")
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replaceAll("\n", "\\n");
}

function buildPlanCalendar(plan, items) {
  const timestamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Atlas Abroad//Custom Planning Export//EN",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${escapeIcal(plan.application_label || "Atlas plan")}`,
  ];

  sortPlanItems(items).forEach((item, index) => {
    const startDate = (item.planned_date || new Date().toISOString().slice(0, 10)).replaceAll("-", "");
    const endDateObject = new Date(`${item.planned_date || new Date().toISOString().slice(0, 10)}T00:00:00`);
    endDateObject.setDate(endDateObject.getDate() + 1);
    const endDate = endDateObject.toISOString().slice(0, 10).replaceAll("-", "");
    const description = [item.note, item.rationale].filter(Boolean).join(" ");

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${plan.application_id || "atlas"}-${index + 1}@atlas.local`);
    lines.push(`DTSTAMP:${timestamp}`);
    lines.push(`DTSTART;VALUE=DATE:${startDate}`);
    lines.push(`DTEND;VALUE=DATE:${endDate}`);
    lines.push(`SUMMARY:${escapeIcal(item.title)}`);
    lines.push(`DESCRIPTION:${escapeIcal(description)}`);
    lines.push("END:VEVENT");
  });

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

function downloadCalendar(filename, content) {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

export default function PlanningPage() {
  const [overview, setOverview] = useState(null);
  const [selectedApplicationId, setSelectedApplicationId] = useState("");
  const [selectedPace, setSelectedPace] = useState("balanced");
  const [plan, setPlan] = useState(null);
  const [editablePlanItems, setEditablePlanItems] = useState([]);
  const [draftPlanItems, setDraftPlanItems] = useState([]);
  const [overviewState, setOverviewState] = useState("loading");
  const [planState, setPlanState] = useState("idle");
  const [saveState, setSaveState] = useState("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [planCustomized, setPlanCustomized] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [assistantMessages, setAssistantMessages] = useState([]);
  const [assistantQuestion, setAssistantQuestion] = useState("");
  const [assistantState, setAssistantState] = useState("idle");
  const [expandedPlanItemId, setExpandedPlanItemId] = useState(null);
  const assistantThreadRef = useRef(null);

  useEffect(() => {
    const node = assistantThreadRef.current;
    if (node) {
      node.scrollTop = node.scrollHeight;
    }
  }, [assistantMessages, assistantState]);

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
        } else {
          setSelectedApplicationId("");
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
  const displayedPlanItems = sortPlanItems(editablePlanItems);
  const draftDisplayedPlanItems = draftPlanItems;
  const plannerBackend = overview?.planner_backend;

  function applyLoadedPlan(data) {
    const hydratedItems = hydratePlanItems(data.plan_items);
    const persistedAssistantMessages = (data.assistant_messages || []).map((message) => ({
      id: `assistant-persisted-${message.id}`,
      role: message.role,
      text: message.text,
      appliedChanges: message.appliedChanges || 0,
      isError: false,
    }));
    if (data.pace?.key && data.pace.key !== selectedPace) {
      setSelectedPace(data.pace.key);
    }
    setPlan(data);
    setEditablePlanItems(hydratedItems);
    setDraftPlanItems(hydratedItems);
    setPlanCustomized(Boolean(data.planner_backend?.customized));
    setHasUnsavedChanges(false);
    setSaveState("idle");
    setAssistantMessages([
      {
        id: `assistant-intro-${Date.now()}`,
        role: "assistant",
        text: buildAssistantIntro(data),
        appliedChanges: 0,
      },
      ...persistedAssistantMessages,
    ]);
    setAssistantQuestion("");
    setAssistantState("idle");
    setPlanState("ready");
  }

  useEffect(() => {
    let isCancelled = false;

    async function loadCurrentPlan() {
      if (!selectedApplicationId) {
        return;
      }

      setPlanState("loading");
      setErrorMessage("");

      try {
        const data = await fetchJson(`/api/planning/current?application_id=${selectedApplicationId}&pace=${selectedPace}`);
        if (isCancelled) {
          return;
        }
        applyLoadedPlan(data);
      } catch (error) {
        if (isCancelled) {
          return;
        }
        if (error.message === "Plan not found") {
          setPlan(null);
          setEditablePlanItems([]);
          setDraftPlanItems([]);
          setPlanCustomized(false);
          setHasUnsavedChanges(false);
          setAssistantMessages([]);
          setAssistantQuestion("");
          setAssistantState("idle");
          setPlanState("idle");
          return;
        }
        setPlanState("error");
        setErrorMessage(error.message);
      }
    }

    if (overviewState === "ready") {
      loadCurrentPlan();
    }

    return () => {
      isCancelled = true;
    };
  }, [overviewState, selectedApplicationId, selectedPace]);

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
          regenerate: true,
        }),
      });
      applyLoadedPlan(data);
    } catch (error) {
      setPlanState("error");
      setErrorMessage(error.message);
    }
  }

  function handlePlanItemChange(itemId, field, value) {
    setDraftPlanItems((currentItems) =>
      currentItems.map((item) => {
        if (item.id !== itemId) {
          return item;
        }

        const nextItem = { ...item, [field]: value };
        if (field === "planned_date") {
          nextItem.planned_date_display = formatDateDisplay(value);
          nextItem.state = deadlineTone(value);
        }
        if (field === "category" && !PLAN_CATEGORIES.includes(value)) {
          nextItem.category = "Planning";
        }
        return nextItem;
      }),
    );
    setHasUnsavedChanges(true);
  }

  function handleAddCustomItem() {
    setDraftPlanItems((currentItems) => [
      ...currentItems,
      buildCustomPlanItem(selectedApplication?.application_deadline),
    ]);
    setHasUnsavedChanges(true);
  }

  function handleRemovePlanItem(itemId) {
    setDraftPlanItems((currentItems) => currentItems.filter((item) => item.id !== itemId));
    setHasUnsavedChanges(true);
  }

  async function handleSaveCustomization() {
    if (!selectedApplicationId) {
      return;
    }
    setSaveState("loading");
    setErrorMessage("");
    try {
      const data = await fetchJson("/api/planning/save", {
        method: "POST",
        body: JSON.stringify({
          application_id: selectedApplicationId,
          pace: selectedPace,
          plan_items: sortPlanItems(draftPlanItems),
        }),
      });
      applyLoadedPlan(data);
      setSaveState("ready");
    } catch (error) {
      setSaveState("error");
      setErrorMessage(error.message);
    }
  }

  function handleResetCustomization() {
    if (!editablePlanItems.length) {
      return;
    }
    setDraftPlanItems(editablePlanItems);
    setHasUnsavedChanges(false);
  }

  function handleAssistantComposerKeyDown(event) {
    if (event.key !== "Enter") {
      return;
    }
    if (event.shiftKey) {
      return;
    }
    event.preventDefault();
    if (!plan || !assistantQuestion.trim() || plannerBackend?.configured === false || assistantState === "loading") {
      return;
    }
    handleAskAssistant(event);
  }

  async function handleAskAssistant(event) {
    event.preventDefault();
    if (!plan || !assistantQuestion.trim()) {
      return;
    }

    const question = assistantQuestion.trim();
    const userMessage = {
      id: `assistant-user-${Date.now()}`,
      role: "user",
      text: question,
    };

    setAssistantMessages((currentMessages) => [...currentMessages, userMessage]);
    setAssistantQuestion("");
    setAssistantState("loading");

    try {
      const data = await fetchJson("/api/planning/assistant", {
        method: "POST",
        body: JSON.stringify({
          application_id: selectedApplicationId,
          pace: selectedPace,
          question,
          plan_items: draftDisplayedPlanItems,
        }),
      });

      if ((data.plan_changes || []).length > 0) {
        const nextItems = applyAssistantPlanChanges(draftPlanItems, data.plan_changes);
        setDraftPlanItems(nextItems);
        setHasUnsavedChanges(true);
      }

      setAssistantMessages((currentMessages) => [
        ...currentMessages,
        {
          id: `assistant-reply-${Date.now()}`,
          role: "assistant",
          text: data.reply,
          appliedChanges: data.plan_changes?.length || 0,
        },
      ]);
      setAssistantState("ready");
    } catch (error) {
      setAssistantMessages((currentMessages) => [
        ...currentMessages,
        {
          id: `assistant-error-${Date.now()}`,
          role: "assistant",
          text: error.message,
          appliedChanges: 0,
          isError: true,
        },
      ]);
      setAssistantState("error");
    }
  }

  function handleExportPlan() {
    if (!plan || displayedPlanItems.length === 0) {
      return;
    }
    const icalContent = buildPlanCalendar(plan, displayedPlanItems);
    downloadCalendar(`${plan.application_id}-${selectedPace}-custom-plan.ics`, icalContent);
  }

  return (
    <>
      <PageHero
        eyebrow="Planning Assistant"
        title="Build a plan from your active application progress"
        summary="Planning now reads the selected application’s live tracking progress first, then turns the generated result into an editable draft you can customize before export."
        actions={[
          { label: "Generate AI plan", href: "#plan-canvas", variant: "button" },
          { label: "Open applications", href: "/applications", variant: "button button-secondary" },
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
          Set `GEMINI_API_KEY` and restart the Django server to enable real AI plan generation. Current target model is{" "}
          <strong>{plannerBackend.model}</strong>.
        </section>
      ) : null}

      {overviewState === "loading" ? <section className="planner-banner">Loading planning workspace...</section> : null}
      {planState === "loading" && selectedApplication ? <section className="planner-banner">Loading saved plan...</section> : null}

      {overviewState === "ready" && !selectedApplication ? (
        <section className="planner-empty">
          <h3>No active applications yet</h3>
          <p>Create an application in the Applications workspace first, then return here to generate a plan from its milestones and tasks.</p>
        </section>
      ) : null}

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
                      setEditablePlanItems([]);
                      setDraftPlanItems([]);
                      setPlanCustomized(false);
                      setHasUnsavedChanges(false);
                      setSaveState("idle");
                      setAssistantMessages([]);
                      setAssistantQuestion("");
                      setAssistantState("idle");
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
                    <span className="pill pill-muted">{application.progress?.completion_percent || 0}% complete</span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className="planner-panel">
            <div className="planner-panel-header">
              <div>
                <p className="planner-label">Active application progress</p>
                <h2>{selectedApplication.program_label}</h2>
              </div>
              <div className="planner-meta">
                <span className="planner-source">{selectedApplication.requirements_source.label}</span>
                <span className="planner-muted">Checked {selectedApplication.requirements_source.last_checked}</span>
              </div>
            </div>

            <div className="stats-grid">
              <article className="stat-card">
                <span className="stat-value">{selectedApplication.progress?.completion_percent || 0}%</span>
                <span className="stat-label">Application completion</span>
              </article>
              <article className="stat-card">
                <span className="stat-value">
                  {selectedApplication.progress?.completed_tasks || 0}/{selectedApplication.progress?.total_tasks || 0}
                </span>
                <span className="stat-label">Tasks completed</span>
              </article>
              <article className="stat-card">
                <span className="stat-value">
                  {selectedApplication.progress?.completed_milestones || 0}/{selectedApplication.progress?.total_milestones || 0}
                </span>
                <span className="stat-label">Milestones completed</span>
              </article>
              <article className="stat-card">
                <span className="stat-value">{selectedApplication.progress?.documents_mapped || 0}</span>
                <span className="stat-label">Mapped documents</span>
              </article>
              <article className="stat-card">
                <span className="stat-value">{selectedApplication.outstanding_requirements}</span>
                <span className="stat-label">Outstanding actions</span>
              </article>
              <article className="stat-card">
                <span className="stat-value">{selectedApplication.progress?.active_milestone || "Completed"}</span>
                <span className="stat-label">Current milestone</span>
              </article>
            </div>

            <div className="planner-columns">
              <div>
                <div className="planner-subheader">
                  <h3>Requirements from tracked work</h3>
                  <span className="planner-muted">Derived from milestones and tasks</span>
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
                  <h3>Deadline view</h3>
                  <span className="planner-muted">Unified from milestone dates</span>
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
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={handleExportPlan}
                  disabled={!plan || displayedPlanItems.length === 0}
                >
                  Export customized iCal
                </button>
                {plan ? (
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={handleGeneratePlan}
                    disabled={planState === "loading" || plannerBackend?.configured === false}
                  >
                    {planState === "loading" ? "Regenerating..." : "Regenerate plan"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button"
                    onClick={handleGeneratePlan}
                    disabled={planState === "loading" || plannerBackend?.configured === false}
                  >
                    {planState === "loading" ? "Generating..." : "Generate plan"}
                  </button>
                )}
              </div>
            </div>

            <div className="pace-picker" role="radiogroup" aria-label="Planning pace">
              {overview.pace_options.map((pace) => (
                <button
                  key={pace.key}
                  type="button"
                  className={pace.key === selectedPace ? "pace-option active" : "pace-option"}
                  onClick={() => {
                    setSelectedPace(pace.key);
                    setPlan(null);
                    setEditablePlanItems([]);
                    setDraftPlanItems([]);
                    setPlanCustomized(false);
                    setHasUnsavedChanges(false);
                    setSaveState("idle");
                    setAssistantMessages([]);
                    setAssistantQuestion("");
                    setAssistantState("idle");
                    setPlanState("idle");
                  }}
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
                    <p className="planner-muted planner-plan-meta">
                      {plan.planner_backend.provider} · {plan.planner_backend.model} · {plan.planner_backend.cache_hit ? "cached result" : "fresh generation"}
                    </p>
                  </div>
                  <div className="pill-row">
                    <span className="pill">{plan.pace.label}</span>
                    {planCustomized ? <span className="pill pill-muted">Customized locally</span> : null}
                    {hasUnsavedChanges ? <span className="pill pill-alert">Unsaved edits</span> : null}
                  </div>
                </div>

                <div className="planner-columns">
                  <div>
                    <div className="planner-subheader">
                      <div>
                        <h3>Editable plan timeline</h3>
                        <span className="planner-muted">{draftDisplayedPlanItems.length} scheduled actions</span>
                      </div>
                      <div className="planner-actions planner-actions-inline">
                        <button
                          type="button"
                          className="button"
                          onClick={handleSaveCustomization}
                          disabled={!hasUnsavedChanges || saveState === "loading"}
                        >
                          {saveState === "loading" ? "Saving..." : "Save changes"}
                        </button>
                        <button type="button" className="button button-secondary" onClick={handleAddCustomItem}>
                          Add custom action
                        </button>
                        <button
                          type="button"
                          className="button button-secondary"
                          onClick={handleResetCustomization}
                          disabled={!hasUnsavedChanges || saveState === "loading"}
                        >
                          Reset changes
                        </button>
                      </div>
                    </div>

                    <div className="timeline-list">
                      {draftDisplayedPlanItems.map((item) => {
                        const isExpanded = expandedPlanItemId === item.id;
                        return (
                          <article
                            key={item.id}
                            className={isExpanded ? "timeline-item timeline-item-editable timeline-item-expanded" : "timeline-item timeline-item-compact"}
                          >
                            <button
                              type="button"
                              className="timeline-item-summary"
                              aria-expanded={isExpanded}
                              onClick={() => setExpandedPlanItemId(isExpanded ? null : item.id)}
                            >
                              <span className="timeline-summary-date">{item.planned_date_display}</span>
                              <span className="timeline-summary-title">{item.title || "Untitled action"}</span>
                              <span className="status-chip" data-tone={item.state}>
                                {item.state}
                              </span>
                              <span className="timeline-summary-chevron" aria-hidden="true">{isExpanded ? "▾" : "▸"}</span>
                            </button>
                            {isExpanded ? (
                              <div className="timeline-copy timeline-copy-editable">
                                <div className="plan-edit-grid">
                                  <label>
                                    Title
                                    <textarea
                                      className="text-input plan-title-input"
                                      value={item.title}
                                      rows={2}
                                      onChange={(event) => handlePlanItemChange(item.id, "title", event.target.value)}
                                    />
                                  </label>
                                </div>

                                <div className="plan-item-meta-row">
                                  <span className="pill pill-muted plan-category-pill">{item.category}</span>
                                  <label className="plan-date-field">
                                    Planned date
                                    <input
                                      className="text-input"
                                      type="date"
                                      value={item.planned_date}
                                      onChange={(event) => handlePlanItemChange(item.id, "planned_date", event.target.value)}
                                    />
                                  </label>
                                </div>

                                <label className="plan-edit-block">
                                  Note
                                  <textarea
                                    value={item.note}
                                    onChange={(event) => handlePlanItemChange(item.id, "note", event.target.value)}
                                  />
                                </label>

                                <div className="plan-item-footer">
                                  <span className="planner-muted">{item.deadline_reference}</span>
                                  <button
                                    type="button"
                                    className="button button-secondary plan-item-delete"
                                    onClick={() => handleRemovePlanItem(item.id)}
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            ) : null}
                          </article>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="planner-subheader">
                      <h3>Plan assistant</h3>
                      <span className="planner-muted">Ask about the current plan or request direct changes</span>
                    </div>
                    <div className="planner-assistant">
                      <div className="planner-assistant-thread" ref={assistantThreadRef}>
                        {assistantMessages.length === 0 ? (
                          <div className="planner-empty planner-empty-compact">
                            <h3>Assistant ready after generation</h3>
                            <p>Generate a plan first. The assistant will summarize the reasoning, answer questions, and can update plan specifics for you.</p>
                          </div>
                        ) : (
                          assistantMessages.map((message) => (
                            <article
                              key={message.id}
                              className={
                                message.role === "user"
                                  ? "assistant-message assistant-message-user"
                                  : message.isError
                                    ? "assistant-message assistant-message-error"
                                    : "assistant-message assistant-message-assistant"
                              }
                            >
                              <div className="assistant-message-meta">
                                <strong>{message.role === "user" ? "You" : "Atlas Assistant"}</strong>
                                {message.appliedChanges ? (
                                  <span className="status-chip" data-tone="completed">
                                    Applied {message.appliedChanges} change{message.appliedChanges === 1 ? "" : "s"}
                                  </span>
                                ) : null}
                              </div>
                              <p>{message.text}</p>
                            </article>
                          ))
                        )}
                      </div>

                      <form className="planner-assistant-form" onSubmit={handleAskAssistant}>
                        <label className="plan-edit-block">
                          Ask the assistant
                          <textarea
                            value={assistantQuestion}
                            onChange={(event) => setAssistantQuestion(event.target.value)}
                            onKeyDown={handleAssistantComposerKeyDown}
                            placeholder="Explain the plan, ask about tradeoffs, or request a change like: move recommendation work 3 days earlier."
                            disabled={!plan || plannerBackend?.configured === false || assistantState === "loading"}
                          />
                        </label>
                        <div className="plan-item-footer">
                          <span className="planner-muted">
                            The assistant answers against the current editable plan and can auto-apply targeted updates.
                          </span>
                          <button
                            type="submit"
                            className="button"
                            disabled={!plan || !assistantQuestion.trim() || plannerBackend?.configured === false || assistantState === "loading"}
                          >
                            {assistantState === "loading" ? "Thinking..." : "Ask assistant"}
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="planner-empty">
                <h3>No plan generated yet</h3>
                <p>Pick an application and pace, then generate a plan. After generation, you can edit the plan items before exporting them.</p>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </>
  );
}

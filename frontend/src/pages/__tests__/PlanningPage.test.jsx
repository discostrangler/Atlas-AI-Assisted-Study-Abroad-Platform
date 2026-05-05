import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import userEvent from "@testing-library/user-event";

import PlanningPage from "../PlanningPage";


function makeJsonResponse({ ok = true, status = 200, body = null } = {}) {
  return {
    ok,
    status,
    json: () => Promise.resolve(body),
  };
}


const STUDENT_OVERVIEW = {
  student_profile: {
    name: "Sam Student",
    target_term: "Fall 2026",
    budget_usd: 50000,
    pacing_preference: "balanced",
    career_goal: "Backend engineer",
    priority_countries: ["United States"],
  },
  generated_at: "2026-05-05T00:00:00Z",
  planner_backend: {
    mode: "ai_hybrid",
    provider: "gemini",
    configured: true,
    model: "gemini-2.5-flash",
  },
  pace_options: [
    { key: "balanced", label: "Balanced", description: "Spread workload" },
    { key: "accelerated", label: "Accelerated", description: "Front-load tasks" },
    { key: "steady", label: "Steady", description: "Light per-week workload" },
  ],
  applications: [
    {
      id: "42",
      status: "Submitted",
      status_key: "submitted",
      program: {
        university: "Test University",
        program_name: "MS in Computer Science",
        country: "United States",
        city: "",
        intake_term: "Fall 2026",
      },
      requirements_source: { label: "Tracker", last_checked: "May 05, 2026" },
      application_deadline: "2026-12-15",
      decision_expected: "2027-03-01",
      requirements: [],
      progress: { completion_percent: 0, completed_tasks: 0, total_tasks: 0,
                  completed_milestones: 0, total_milestones: 0, documents_mapped: 0,
                  active_milestone: "Requirements" },
      application_deadline_display: "Dec 15, 2026",
      application_deadline_state: "scheduled",
      application_deadline_badge: "Scheduled",
      deadline_events: [],
      outstanding_requirements: 0,
      completed_requirements: 0,
      program_label: "Test University - MS in Computer Science",
    },
  ],
};

const EMPTY_OVERVIEW = { ...STUDENT_OVERVIEW, applications: [] };


function installFetchMock(handler) {
  globalThis.fetch = vi.fn().mockImplementation(handler);
}

function renderPlanning() {
  render(
    <MemoryRouter>
      <PlanningPage />
    </MemoryRouter>,
  );
}


describe("PlanningPage", () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("renders the student profile after the overview loads", async () => {
    installFetchMock(async (url) => {
      if (String(url).endsWith("/api/planning/overview")) {
        return makeJsonResponse({ body: STUDENT_OVERVIEW });
      }
      if (String(url).startsWith("/api/planning/current")) {
        return makeJsonResponse({ ok: false, status: 404, body: { detail: "Plan not found" } });
      }
      return makeJsonResponse({ body: {} });
    });
    renderPlanning();
    expect(await screen.findByText("Sam Student")).toBeInTheDocument();
    expect(
      screen.getAllByText(/Test University - MS in Computer Science/).length,
    ).toBeGreaterThan(0);
  });

  it("renders the no-applications empty state when overview has zero apps", async () => {
    installFetchMock(async () => makeJsonResponse({ body: EMPTY_OVERVIEW }));
    renderPlanning();
    expect(
      await screen.findByText(/No active applications yet/i),
    ).toBeInTheDocument();
  });

  it("renders the friendly Gemini-busy message when /api/planning/assistant returns 503", async () => {
    let assistantClicked = false;
    installFetchMock(async (url, options) => {
      const path = String(url);
      if (path.endsWith("/api/planning/overview")) {
        return makeJsonResponse({ body: STUDENT_OVERVIEW });
      }
      if (path.startsWith("/api/planning/current")) {
        // Provide a saved plan so the assistant form is enabled.
        return makeJsonResponse({
          body: {
            application_id: "42",
            application_label: "Test University · MS in CS",
            pace: { key: "balanced", label: "Balanced", description: "" },
            planner_backend: {
              provider: "gemini",
              model: "gemini-2.5-flash",
              cache_hit: true,
            },
            summary: "Initial plan summary.",
            reasoning: [],
            logic_summary: [],
            risk_assessment: [],
            plan_items: [
              {
                id: "p1",
                title: "Draft SOP",
                category: "Writing",
                planned_date: "2026-10-01",
                planned_date_display: "Oct 01, 2026",
                state: "scheduled",
                deadline_reference: "Initial draft",
                note: "",
                rationale: "",
              },
            ],
          },
        });
      }
      if (path.endsWith("/api/planning/assistant")) {
        assistantClicked = true;
        return makeJsonResponse({
          ok: false,
          status: 503,
          body: { detail: "The AI assistant is temporarily busy. Please try again in a moment." },
        });
      }
      return makeJsonResponse({ body: {} });
    });

    renderPlanning();
    await screen.findByText("Sam Student");

    // Wait for the saved plan to load and unlock the assistant form.
    const composer = await screen.findByPlaceholderText(/Explain the plan/i);
    const user = userEvent.setup();
    await user.type(composer, "summarize");
    const askButton = screen.getByRole("button", { name: /Ask assistant/i });
    await user.click(askButton);

    expect(assistantClicked).toBe(true);
    expect(
      await screen.findByText(/The AI assistant is temporarily busy/i),
    ).toBeInTheDocument();
  });
});

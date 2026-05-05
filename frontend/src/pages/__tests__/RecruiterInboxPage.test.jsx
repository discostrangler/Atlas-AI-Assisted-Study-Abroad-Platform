import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import RecruiterInboxPage from "../RecruiterInboxPage";

vi.mock("../../api/recruiterApi", () => ({
  listRecruiterApplications: vi.fn(),
  patchRecruiterApplication: vi.fn(),
}));

import { listRecruiterApplications } from "../../api/recruiterApi";


const SAMPLE_ROWS = [
  {
    id: "app-1",
    backendApplicationId: 1,
    name: "Mia Chen",
    program: "MS in Computer Science — Demo Track A",
    programId: 15,
    programDegreeLevel: "Masters",
    degree: "msc",
    status: "offer",
    rawStatus: "decision",
    rawDecisionOutcome: "admit",
    completenessPct: 100,
    country: "China",
    priorSchool: "Tsinghua University",
    gpa: "3.92",
    residency: "intl",
    rubricScore: 9.0,
    submittedAt: "2026-04-22",
    lorReceived: 3,
    lorRequired: 3,
    reviewer: { id: 7, full_name: "Demo Recruiter", email: "demo.recruiter@atlas.demo" },
    reviewerLine: "Demo Recruiter",
    offerLine: "Offer sent",
    waitlistRank: null,
    email: "mia.chen@atlas.demo",
  },
  {
    id: "app-2",
    backendApplicationId: 2,
    name: "Rahul Verma",
    program: "MS in Data Science — Demo Track B",
    programId: 16,
    programDegreeLevel: "Masters",
    degree: "msc",
    status: "submitted",
    rawStatus: "submitted",
    rawDecisionOutcome: null,
    completenessPct: 100,
    country: "India",
    priorSchool: "IIT Bombay",
    gpa: "3.78",
    residency: "intl",
    rubricScore: null,
    submittedAt: "2026-04-22",
    lorReceived: 3,
    lorRequired: 3,
    reviewer: null,
    reviewerLine: "Unassigned",
    offerLine: null,
    waitlistRank: null,
    email: "rahul.verma@atlas.demo",
  },
];

function renderPage(extraProps = {}) {
  const props = {
    currentUser: { id: 7, role: "recruiter", email: "demo.recruiter@atlas.demo" },
    ...extraProps,
  };
  render(
    <MemoryRouter>
      <RecruiterInboxPage {...props} />
    </MemoryRouter>,
  );
}


describe("RecruiterInboxPage", () => {
  it("renders the empty state when the API returns no rows", async () => {
    listRecruiterApplications.mockResolvedValue({ applications: [] });
    renderPage();
    expect(await screen.findByText(/No applications match your filters\./i)).toBeInTheDocument();
  });

  it("renders applicant names and program titles when populated", async () => {
    listRecruiterApplications.mockResolvedValue({ applications: SAMPLE_ROWS });
    renderPage();
    expect(await screen.findByText("Mia Chen")).toBeInTheDocument();
    expect(screen.getByText("Rahul Verma")).toBeInTheDocument();
    // Both rows render — the empty-state copy must NOT be on screen.
    expect(screen.queryByText(/No applications match your filters\./i)).not.toBeInTheDocument();
  });

  it("shows the unassigned reviewer label when reviewer is null", async () => {
    listRecruiterApplications.mockResolvedValue({ applications: SAMPLE_ROWS });
    renderPage();
    await screen.findByText("Rahul Verma");
    expect(screen.getAllByText(/Unassigned/i).length).toBeGreaterThan(0);
  });

  it("renders an error message banner when the API fails", async () => {
    listRecruiterApplications.mockRejectedValue(new Error("Backend down"));
    renderPage();
    await waitFor(() => {
      expect(screen.getByText(/Load failed/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Backend down/)).toBeInTheDocument();
  });
});

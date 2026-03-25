import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { getCurrentProfile, logout } from "./api/profileApi";
import AuthPage from "./pages/AuthPage";
import AccessDeniedPage from "./pages/AccessDeniedPage";
import MainLayout from "./layouts/MainLayout";
import ApplicationDetailPage from "./pages/ApplicationDetailPage";
import ApplicationsPage from "./pages/ApplicationsPage";
import ComparePage from "./pages/ComparePage";
import { mockPrograms } from "./data/mockPrograms";
import DashboardPage from "./pages/DashboardPage";
import DiscoveryPage from "./pages/DiscoveryPage";
import PlaceholderWorkspacePage from "./pages/PlaceholderWorkspacePage";
import PlanningPage from "./pages/PlanningPage";
import ProfilePage from "./pages/ProfilePage";
import ShortlistPage from "./pages/ShortlistPage";

const THEME_STORAGE_KEY = "atlas-theme";

function TimelineRedirect() {
  const { search } = useLocation();
  const app = new URLSearchParams(search).get("app");
  const params = new URLSearchParams({ tab: "timeline" });
  if (app) params.set("app", app);
  return <Navigate to={`/applications?${params}`} replace />;
}

function DocumentsRedirect() {
  const { search } = useLocation();
  const app = new URLSearchParams(search).get("app");
  const params = new URLSearchParams({ tab: "documents" });
  if (app) params.set("app", app);
  return <Navigate to={`/applications?${params}`} replace />;
}

function SessionScreen({ title, summary }) {
  return (
    <div className="session-screen">
      <section className="planner-panel session-card">
        <p className="eyebrow">Atlas</p>
        <h1>{title}</h1>
        <p className="page-summary">{summary}</p>
      </section>
    </div>
  );
}

function blockedPathsForRole(role) {
  if (role === "student") {
    return ["/university-profile", "/programs", "/change-history", "/applicants", "/users", "/templates", "/governance", "/analytics"];
  }

  if (role === "recruiter") {
    return ["/discovery", "/shortlist", "/compare", "/applications", "/applications/:appId", "/timeline", "/documents", "/planning", "/profile", "/users", "/templates", "/governance", "/analytics"];
  }

  return ["/discovery", "/shortlist", "/compare", "/applications", "/applications/:appId", "/timeline", "/documents", "/planning", "/profile", "/university-profile", "/programs", "/change-history", "/applicants"];
}

function recruiterRoutes() {
  return [
    {
      path: "/",
      label: "Home",
      element: (
        <PlaceholderWorkspacePage
          eyebrow="Recruiter Home"
          title="Recruiter workspace"
          summary="Recruiters should land in their own workspace, not in applicant features. These tabs are placeholders for the recruiter surface described in the sprint docs."
          highlights={[
            { title: "University Profile", text: "Create and manage the university identity that applicants can trust and view." },
            { title: "Programs", text: "Maintain program details, deadlines, and visible requirements for applicants." },
            { title: "Change History", text: "Track who changed program details and when key fields were updated." },
            { title: "Applicants", text: "Review inbound applicant activity and program-level interest in one place." },
          ]}
        />
      ),
    },
    {
      path: "/university-profile",
      label: "University Profile",
      element: (
        <PlaceholderWorkspacePage
          eyebrow="Recruiter"
          title="University profile"
          summary="This tab is reserved for recruiter-owned institution details and branding."
          highlights={[
            { title: "Identity", text: "University name, location, and profile copy should live here." },
            { title: "Trust", text: "Applicants should see recruiter-managed information, not student-side placeholders." },
          ]}
        />
      ),
    },
    {
      path: "/programs",
      label: "Programs",
      element: (
        <PlaceholderWorkspacePage
          eyebrow="Recruiter"
          title="Program management"
          summary="This area is the future home for recruiter editing of program details, deadlines, and application requirements."
          highlights={[
            { title: "Catalog updates", text: "Edit program content and publish deadline changes." },
            { title: "Requirement accuracy", text: "Keep applicant-facing program data current and trustworthy." },
          ]}
        />
      ),
    },
    {
      path: "/change-history",
      label: "Change History",
      element: (
        <PlaceholderWorkspacePage
          eyebrow="Recruiter"
          title="Change history"
          summary="Sprint 2 calls for a basic history trail on recruiter updates. This tab reserves the correct home for that feature."
          highlights={[
            { title: "Audit trail", text: "Record who changed a program, what changed, and when it changed." },
          ]}
        />
      ),
    },
    {
      path: "/applicants",
      label: "Applicants",
      element: (
        <PlaceholderWorkspacePage
          eyebrow="Recruiter"
          title="Applicant pipeline"
          summary="Recruiter-facing applicant tools are not implemented yet, but this tab belongs in the recruiter workspace rather than the applicant shell."
          highlights={[
            { title: "Pipeline view", text: "Future recruiter review of applicant demand and status signals can live here." },
          ]}
        />
      ),
    },
  ];
}

function adminRoutes() {
  return [
    {
      path: "/",
      label: "Home",
      element: (
        <PlaceholderWorkspacePage
          eyebrow="Admin Home"
          title="Admin workspace"
          summary="Admins should land in a governance-focused workspace, separate from applicant and recruiter flows."
          highlights={[
            { title: "Users & Roles", text: "Assign student, recruiter, and admin roles and control access." },
            { title: "Templates", text: "Manage reusable requirement templates for programs." },
            { title: "Governance", text: "Moderate system rules, reusable structures, and operational controls." },
            { title: "Analytics", text: "View platform activity, user trends, and system oversight signals." },
          ]}
        />
      ),
    },
    {
      path: "/users",
      label: "Users & Roles",
      element: (
        <PlaceholderWorkspacePage
          eyebrow="Admin"
          title="Users and roles"
          summary="This tab is the correct home for assigning and managing access by role."
          highlights={[
            { title: "Access control", text: "Students, recruiters, and admins should be created and governed here." },
          ]}
        />
      ),
    },
    {
      path: "/templates",
      label: "Templates",
      element: (
        <PlaceholderWorkspacePage
          eyebrow="Admin"
          title="Requirement templates"
          summary="Sprint 2 puts reusable requirement templates under admin responsibility."
          highlights={[
            { title: "Reusable structure", text: "Standard document requirements and timeline scaffolds should live here." },
          ]}
        />
      ),
    },
    {
      path: "/governance",
      label: "Governance",
      element: (
        <PlaceholderWorkspacePage
          eyebrow="Admin"
          title="Governance"
          summary="System-level controls should sit in an admin-only area, not in applicant-facing screens."
          highlights={[
            { title: "Policy controls", text: "Program moderation, platform rules, and reusable standards can be managed here later." },
          ]}
        />
      ),
    },
    {
      path: "/analytics",
      label: "Analytics",
      element: (
        <PlaceholderWorkspacePage
          eyebrow="Admin"
          title="Analytics"
          summary="Platform oversight metrics belong in the admin shell."
          highlights={[
            { title: "Oversight", text: "Usage, growth, and health signals can be surfaced here when the admin feature set is built." },
          ]}
        />
      ),
    },
  ];
}

export default function App() {
  const [theme, setTheme] = useState(() => window.localStorage.getItem(THEME_STORAGE_KEY) || "bright");
  const [authState, setAuthState] = useState("loading");
  const [currentUser, setCurrentUser] = useState(null);
  const [shortlistedIds, setShortlistedIds] = useState(["tud-ds", "utwente-cs"]);
  const [comparedIds, setComparedIds] = useState(["tud-ds", "ubc-mscs"]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      try {
        const profile = await getCurrentProfile();
        if (!active) return;
        setCurrentUser(profile);
      } catch {
        if (!active) return;
        setCurrentUser(null);
      } finally {
        if (active) {
          setAuthState("ready");
        }
      }
    }

    bootstrapSession();

    return () => {
      active = false;
    };
  }, []);

  const toggleShortlist = (programId) => {
    setShortlistedIds((currentIds) =>
      currentIds.includes(programId) ? currentIds.filter((id) => id !== programId) : [...currentIds, programId],
    );
  };

  const toggleCompare = (programId) => {
    setComparedIds((currentIds) => {
      if (currentIds.includes(programId)) {
        return currentIds.filter((id) => id !== programId);
      }

      if (currentIds.length >= 4) {
        return currentIds;
      }

      return [...currentIds, programId];
    });
  };

  const shortlistedPrograms = mockPrograms.filter((program) => shortlistedIds.includes(program.id));
  const comparedPrograms = mockPrograms.filter((program) => comparedIds.includes(program.id));

  async function handleLogout() {
    await logout();
    setCurrentUser(null);
  }

  function handleAuthenticated(profile) {
    setCurrentUser(profile);
    setAuthState("ready");
  }

  const studentRoutes = [
    { path: "/", label: "Home", element: <DashboardPage currentUser={currentUser} /> },
    {
      path: "/discovery",
      label: "Discovery",
      element: (
        <DiscoveryPage
          programs={mockPrograms}
          shortlistedIds={shortlistedIds}
          comparedIds={comparedIds}
          onToggleShortlist={toggleShortlist}
          onToggleCompare={toggleCompare}
        />
      ),
    },
    {
      path: "/shortlist",
      label: "Shortlist",
      element: (
        <ShortlistPage
          shortlistedPrograms={shortlistedPrograms}
          comparedIds={comparedIds}
          onToggleShortlist={toggleShortlist}
          onToggleCompare={toggleCompare}
        />
      ),
    },
    {
      path: "/compare",
      label: "Compare",
      element: <ComparePage comparedPrograms={comparedPrograms} />,
    },
    {
      path: "/applications",
      label: "Applications",
      element: (
        <ApplicationsPage
          shortlistedPrograms={shortlistedPrograms}
          availableToAdd={mockPrograms.filter((program) => !shortlistedIds.includes(program.id))}
          onToggleShortlist={toggleShortlist}
        />
      ),
    },
    { path: "/planning", label: "Planning", element: <PlanningPage /> },
    {
      path: "/profile",
      label: "Profile",
      element: <ProfilePage profile={currentUser} onProfileChange={setCurrentUser} onLogout={handleLogout} />,
    },
  ];

  const routes =
    currentUser?.role === "student"
      ? studentRoutes
      : currentUser?.role === "recruiter"
        ? recruiterRoutes()
        : adminRoutes();

  if (authState === "loading") {
    return (
      <SessionScreen
        title="Checking your session"
        summary="Atlas is loading your role-aware workspace."
      />
    );
  }

  if (!currentUser) {
    return (
      <AuthPage
        onAuthenticated={handleAuthenticated}
        theme={theme}
        onToggleTheme={() => setTheme((currentTheme) => (currentTheme === "bright" ? "dark" : "bright"))}
      />
    );
  }

  return (
    <Routes>
      <Route
        element={
          <MainLayout
            routes={routes}
            currentUser={currentUser}
            theme={theme}
            onToggleTheme={() => setTheme((currentTheme) => (currentTheme === "bright" ? "dark" : "bright"))}
            onLogout={handleLogout}
          />
        }
      >
        {routes.map((route) => (
          <Route key={route.path} path={route.path} element={route.element} />
        ))}
        <Route path="/access-denied" element={<AccessDeniedPage currentUser={currentUser} />} />
        {blockedPathsForRole(currentUser.role).map((path) => (
          <Route key={path} path={path} element={<AccessDeniedPage currentUser={currentUser} />} />
        ))}
        {currentUser.role === "student" ? <Route path="/applications/:appId" element={<ApplicationDetailPage />} /> : null}
        {currentUser.role === "student" ? <Route path="/timeline" element={<TimelineRedirect />} /> : null}
        {currentUser.role === "student" ? <Route path="/documents" element={<DocumentsRedirect />} /> : null}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

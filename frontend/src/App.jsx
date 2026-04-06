import { useEffect, useMemo, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { getCurrentProfile, logout } from "./api/profileApi";
import { addToShortlist, getApplicationsOverview, getPrograms, removeFromShortlist } from "./api/trackingApi";
import AccessDeniedPage from "./pages/AccessDeniedPage";
import AdminUsersPage from "./pages/AdminUsersPage";
import ApplicationDetailPage from "./pages/ApplicationDetailPage";
import ApplicationsPage from "./pages/ApplicationsPage";
import AuthPage from "./pages/AuthPage";
import ComparePage from "./pages/ComparePage";
import DashboardPage from "./pages/DashboardPage";
import DiscoveryPage from "./pages/DiscoveryPage";
import PlaceholderWorkspacePage from "./pages/PlaceholderWorkspacePage";
import PlanningPage from "./pages/PlanningPage";
import ProfilePage from "./pages/ProfilePage";
import ProgramsPage from "./pages/ProgramsPage";
import ShortlistPage from "./pages/ShortlistPage";
import MainLayout from "./layouts/MainLayout";

const THEME_STORAGE_KEY = "atlas-theme";

function normalizeProgram(apiProgram) {
  let years = Number(apiProgram.duration_years ?? 0);
  let months = Number(apiProgram.duration_months ?? 0);
  if ((!Number.isFinite(years) || !Number.isFinite(months)) && apiProgram.duration) {
    const parts = String(apiProgram.duration).split("-");
    if (parts.length === 2) {
      years = Number(parts[0] || 0);
      months = Number(parts[1] || 0);
    }
  }
  if (!Number.isFinite(years) || years < 0) years = 0;
  if (!Number.isFinite(months) || months < 0) months = 0;
  const durationLabel = `${years} year${years === 1 ? "" : "s"} ${months} month${months === 1 ? "" : "s"}`;

  return {
    id: apiProgram.id,
    university: apiProgram.university || "",
    program: apiProgram.name || "",
    country: apiProgram.country || "Unknown",
    city: apiProgram.city || "",
    degreeLevel: apiProgram.degree_level || "Masters",
    subject: apiProgram.major || "General",
    tuition: Number(apiProgram.tuition || 0),
    livingCost: Number(apiProgram.living_cost || 0),
    duration: durationLabel,
    intake: apiProgram.intake_term || "TBD",
    deadline: apiProgram.deadline || "TBD",
    rankingBand: apiProgram.ranking_band || "N/A",
    scholarship: Boolean(apiProgram.scholarship),
    internship: Boolean(apiProgram.internship),
    minGpa: Number(apiProgram.min_gpa || 0),
    englishRequirement: apiProgram.english_requirement || "N/A",
    eligible: Boolean(apiProgram.eligible),
    matchScore: 80,
    fitReasons: [`Program in ${apiProgram.country || "target country"}`, "Visible in recruiter catalog"],
    cautions: [],
  };
}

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

export default function App() {
  const [theme, setTheme] = useState(() => window.localStorage.getItem(THEME_STORAGE_KEY) || "bright");
  const [authState, setAuthState] = useState("loading");
  const [currentUser, setCurrentUser] = useState(null);

  const [studentPrograms, setStudentPrograms] = useState([]);
  const [studentShortlistedIds, setStudentShortlistedIds] = useState([]);
  const [comparedIds, setComparedIds] = useState([]);
  const [studentDataState, setStudentDataState] = useState("idle");
  const [studentError, setStudentError] = useState("");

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
        if (active) setAuthState("ready");
      }
    }
    bootstrapSession();
    return () => {
      active = false;
    };
  }, []);

  async function refreshStudentData({ silent = false } = {}) {
    if (!currentUser || currentUser.role !== "student") return;
    if (!silent) {
      setStudentDataState("loading");
    }
    setStudentError("");
    try {
      const [programsResponse, overviewResponse] = await Promise.all([
        getPrograms(),
        getApplicationsOverview(),
      ]);
      const programs = (programsResponse.programs || []).map(normalizeProgram);
      const shortlistedIds = (overviewResponse.shortlisted || []).map((p) => p.id);
      setStudentPrograms(programs);
      setStudentShortlistedIds(shortlistedIds);
      setComparedIds((prev) => prev.filter((id) => programs.some((program) => program.id === id)).slice(0, 4));
      if (!silent) {
        setStudentDataState("ready");
      }
    } catch (err) {
      setStudentError(err.message);
      if (!silent) {
        setStudentDataState("error");
      }
    }
  }

  useEffect(() => {
    if (currentUser?.role === "student") {
      refreshStudentData();
    } else {
      setStudentPrograms([]);
      setStudentShortlistedIds([]);
      setComparedIds([]);
      setStudentDataState("idle");
      setStudentError("");
    }
  }, [currentUser?.id, currentUser?.role]);

  async function toggleShortlist(programId) {
    if (!currentUser || currentUser.role !== "student") return;
    try {
      if (studentShortlistedIds.includes(programId)) {
        await removeFromShortlist(programId);
      } else {
        await addToShortlist(programId);
      }
      await refreshStudentData({ silent: true });
    } catch (err) {
      setStudentError(err.message);
    }
  }

  function toggleCompare(programId) {
    setComparedIds((currentIds) => {
      if (currentIds.includes(programId)) {
        return currentIds.filter((id) => id !== programId);
      }
      if (currentIds.length >= 4) {
        return currentIds;
      }
      return [...currentIds, programId];
    });
  }

  const shortlistedPrograms = useMemo(
    () => studentPrograms.filter((program) => studentShortlistedIds.includes(program.id)),
    [studentPrograms, studentShortlistedIds],
  );

  const comparedPrograms = useMemo(
    () => studentPrograms.filter((program) => comparedIds.includes(program.id)),
    [studentPrograms, comparedIds],
  );

  async function handleLogout() {
    await logout();
    setCurrentUser(null);
    setStudentPrograms([]);
    setStudentShortlistedIds([]);
    setComparedIds([]);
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
          programs={studentPrograms}
          shortlistedIds={studentShortlistedIds}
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
    { path: "/compare", label: "Compare", element: <ComparePage comparedPrograms={comparedPrograms} /> },
    { path: "/applications", label: "Applications", element: <ApplicationsPage /> },
    { path: "/planning", label: "Planning", element: <PlanningPage /> },
    {
      path: "/profile",
      label: "Profile",
      element: <ProfilePage profile={currentUser} onProfileChange={setCurrentUser} onLogout={handleLogout} />,
    },
  ];

  const recruiterRoutes = [
    {
      path: "/",
      label: "Home",
      element: (
        <PlaceholderWorkspacePage
          eyebrow="Recruiter Home"
          title="Recruiter workspace"
          summary="Manage your recruiter profile and program catalog."
          highlights={[
            { title: "Programs", text: "Create, edit, and deactivate programs." },
            { title: "Profile", text: "Maintain recruiter account and university details." },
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
            { title: "Trust", text: "Applicants should see recruiter-managed information." },
          ]}
        />
      ),
    },
    { path: "/programs", label: "Programs", element: <ProgramsPage role="recruiter" /> },
    {
      path: "/change-history",
      label: "Change History",
      element: (
        <PlaceholderWorkspacePage
          eyebrow="Recruiter"
          title="Change history"
          summary="Track who changed a program, what changed, and when."
          highlights={[{ title: "Audit trail", text: "Program change audit can be reviewed here." }]}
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
          summary="Future recruiter review of applicant demand and status signals."
          highlights={[{ title: "Pipeline view", text: "Recruiter-facing applicant tools can live here." }]}
        />
      ),
    },
    {
      path: "/profile",
      label: "Profile",
      element: <ProfilePage profile={currentUser} onProfileChange={setCurrentUser} onLogout={handleLogout} />,
    },
  ];

  const adminRoutes = [
    {
      path: "/",
      label: "Home",
      element: (
        <PlaceholderWorkspacePage
          eyebrow="Admin Home"
          title="Admin workspace"
          summary="Manage users and the global program catalog."
          highlights={[
            { title: "Users", text: "Edit account status, role, and identity data." },
            { title: "Programs", text: "Edit and deactivate any program." },
          ]}
        />
      ),
    },
    { path: "/users", label: "Users", element: <AdminUsersPage currentUser={currentUser} /> },
    { path: "/programs", label: "Programs", element: <ProgramsPage role="admin" /> },
    {
      path: "/templates",
      label: "Templates",
      element: (
        <PlaceholderWorkspacePage
          eyebrow="Admin"
          title="Requirement templates"
          summary="Manage reusable requirement templates for programs."
          highlights={[{ title: "Reusable structure", text: "Standardized requirement templates can be managed here." }]}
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
          summary="System-level controls and policies."
          highlights={[{ title: "Policy controls", text: "Program moderation and governance tools can live here." }]}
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
          summary="Platform oversight metrics."
          highlights={[{ title: "Oversight", text: "Usage, growth, and health signals can be surfaced here." }]}
        />
      ),
    },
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
        ? recruiterRoutes
        : adminRoutes;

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

  if (currentUser.role === "student" && studentDataState === "loading") {
    return (
      <SessionScreen
        title="Loading student data"
        summary="Fetching programs and shortlist state from the API."
      />
    );
  }

  if (currentUser.role === "student" && studentDataState === "error") {
    return (
      <div className="page-content">
        <section className="planner-banner planner-banner-error">
          {studentError || "Failed to load student data."}
        </section>
      </div>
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
        {currentUser.role === "student" ? <Route path="/applications/:appId" element={<ApplicationDetailPage />} /> : null}
        {currentUser.role === "student" ? <Route path="/timeline" element={<TimelineRedirect />} /> : null}
        {currentUser.role === "student" ? <Route path="/documents" element={<DocumentsRedirect />} /> : null}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

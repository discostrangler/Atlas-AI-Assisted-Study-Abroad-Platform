import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { getCurrentProfile, logout } from "./api/profileApi";
import AccessDeniedPage from "./pages/AccessDeniedPage";
import AdminUsersPage from "./pages/AdminUsersPage";
import ApplicationDetailPage from "./pages/ApplicationDetailPage";
import ApplicationsPage from "./pages/ApplicationsPage";
import AuthPage from "./pages/AuthPage";
import ComparePage from "./pages/ComparePage";
import { mockPrograms } from "./data/mockPrograms";
import DashboardPage from "./pages/DashboardPage";
import DiscoveryPage from "./pages/DiscoveryPage";
import PlaceholderWorkspacePage from "./pages/PlaceholderWorkspacePage";
import RecruiterApplicantDetailPage from "./pages/RecruiterApplicantDetailPage";
import RecruiterApplicationDetailsPage from "./pages/RecruiterApplicationDetailsPage";
import RecruiterDashboardPage from "./pages/RecruiterDashboardPage";
import RecruiterInboxPage from "./pages/RecruiterInboxPage";
import RecruiterMyListingsPage from "./pages/RecruiterMyListingsPage";
import RecruiterProgramSettingsPage from "./pages/RecruiterProgramSettingsPage";
import RecruiterSettingsPage from "./pages/RecruiterSettingsPage";
import PlanningPage from "./pages/PlanningPage";
import ProfilePage from "./pages/ProfilePage";
import ProgramsPage from "./pages/ProgramsPage";
import ShortlistPage from "./pages/ShortlistPage";
import MainLayout from "./layouts/MainLayout";

const THEME_STORAGE_KEY = "atlas-theme";
const BYPASS_LOGIN = true;
const BYPASS_USER = {
  id: "dev-student",
  email: "demo.student@gradpilot.local",
  full_name: "Demo Student",
  role: "student",
  profile: {
    citizenship: "India",
    current_education: "B.Tech in Computer Science",
    target_country: "United States",
    target_degrees: ["Master's"],
  },
};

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

/**
 * Route lists are UX/navigation guards only. Real enforcement is on the API.
 */
function blockedPathsForRole(role) {
  if (role === "student") {
    return [
      "/university-profile",
      "/programs",
      "/change-history",
      "/applicants",
      "/users",
      "/templates",
      "/governance",
      "/analytics",
      "/listings",
      "/inbox",
      "/inbox/:applicationId",
      "/settings",
      "/application-details",
    ];
  }

  if (role === "recruiter") {
    return [
      "/discovery",
      "/shortlist",
      "/compare",
      "/applications",
      "/applications/:appId",
      "/timeline",
      "/documents",
      "/planning",
      "/users",
      "/templates",
      "/governance",
      "/analytics",
    ];
  }

  return [
    "/discovery",
    "/shortlist",
    "/compare",
    "/applications",
    "/applications/:appId",
    "/timeline",
    "/documents",
    "/planning",
    "/university-profile",
    "/change-history",
    "/applicants",
    "/listings",
    "/inbox",
    "/inbox/:applicationId",
    "/settings",
    "/application-details",
  ];
}

function recruiterRoutes(currentUser, setCurrentUser, handleLogout) {
  return [
    {
      path: "/",
      label: "Dashboard",
      element: <RecruiterDashboardPage currentUser={currentUser} />,
    },
    {
      path: "/listings",
      label: "My listings",
      element: <RecruiterMyListingsPage />,
    },
    {
      path: "/programs/:listingId",
      navTo: "/programs/new",
      navMatchPrefix: "/programs",
      label: "Listing editor",
      element: <RecruiterProgramSettingsPage currentUser={currentUser} />,
    },
    {
      path: "/programs/new",
      navTo: "/programs/new",
      navMatchPrefix: "/programs",
      label: "Listing editor",
      element: <RecruiterProgramSettingsPage currentUser={currentUser} />,
    },
    {
      path: "/programs",
      label: "Programs",
      element: <ProgramsPage role="recruiter" />,
    },
    {
      path: "/inbox",
      label: "Applications",
      element: <RecruiterInboxPage />,
    },
    {
      path: "/settings",
      label: "Settings",
      element: <RecruiterSettingsPage currentUser={currentUser} />,
    },
    {
      path: "/profile",
      label: "Profile",
      element: <ProfilePage profile={currentUser} onProfileChange={setCurrentUser} onLogout={handleLogout} />,
    },
  ];
}

function adminRoutes(currentUser, setCurrentUser, handleLogout) {
  return [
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
    {
      path: "/users",
      label: "Users",
      element: <AdminUsersPage currentUser={currentUser} />,
    },
    {
      path: "/programs",
      label: "Programs",
      element: <ProgramsPage role="admin" />,
    },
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
      if (BYPASS_LOGIN) {
        setCurrentUser(BYPASS_USER);
        setAuthState("ready");
        return;
      }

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
          currentUser={currentUser}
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
      element: <ComparePage currentUser={currentUser} comparedPrograms={comparedPrograms} />,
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
    {
      path: "/planning",
      label: "Planning",
      element: <PlanningPage />,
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
        ? recruiterRoutes(currentUser, setCurrentUser, handleLogout)
        : adminRoutes(currentUser, setCurrentUser, handleLogout);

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
        {currentUser.role === "recruiter" ? (
          <>
            <Route path="/application-details" element={<RecruiterApplicationDetailsPage currentUser={currentUser} />} />
            <Route path="/inbox/:applicationId" element={<RecruiterApplicantDetailPage />} />
          </>
        ) : null}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

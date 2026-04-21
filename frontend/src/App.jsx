import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { getCurrentProfile, logout } from "./api/profileApi";
import { addToShortlist, getApplicationsOverview, getPrograms, removeFromShortlist } from "./api/trackingApi";
import MainLayout from "./layouts/MainLayout";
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
import RecruiterApplicantDetailPage from "./pages/RecruiterApplicantDetailPage";
import RecruiterApplicationDetailsPage from "./pages/RecruiterApplicationDetailsPage";
import RecruiterDashboardPage from "./pages/RecruiterDashboardPage";
import RecruiterInboxPage from "./pages/RecruiterInboxPage";
import RecruiterMyListingsPage from "./pages/RecruiterMyListingsPage";
import RecruiterProgramSettingsPage from "./pages/RecruiterProgramSettingsPage";
import RecruiterSettingsPage from "./pages/RecruiterSettingsPage";
import ShortlistPage from "./pages/ShortlistPage";

const THEME_STORAGE_KEY = "atlas-theme";

function degreeKey(value) {
  return String(value || "").toLowerCase().replace(/[^a-z]/g, "");
}

function degreesOverlap(programDegree, targetDegrees) {
  const programKey = degreeKey(programDegree);
  if (!programKey) return false;
  return (targetDegrees || []).some((target) => {
    const targetKeyValue = degreeKey(target);
    if (!targetKeyValue) return false;
    return programKey.includes(targetKeyValue) || targetKeyValue.includes(programKey);
  });
}

/**
 * Profile-aware fit heuristic for the discovery / shortlist cards.
 *
 * This is intentionally simple and deterministic (no network, no AI): the score
 * is nudged up for each profile signal that lines up with the program, and
 * every +N yields a matching one-line reason. Gemini's AI picks call
 * (`rankDiscoveryPrograms`) can still override both fields for the top picks.
 */
function computeFit(apiProgram, currentUser) {
  const profile = currentUser?.profile || {};
  const targetCountry = (profile.target_country || "").trim();
  const targetDegrees = Array.isArray(profile.target_degrees) ? profile.target_degrees : [];
  const programCountry = apiProgram.country || "";
  const programDegree = apiProgram.degree_level || "";

  let score = 60;
  const reasons = [];

  if (targetCountry && programCountry && targetCountry.toLowerCase() === programCountry.toLowerCase()) {
    score += 20;
    reasons.push(`Matches your target country (${programCountry})`);
  }
  if (targetDegrees.length > 0 && degreesOverlap(programDegree, targetDegrees)) {
    score += 15;
    reasons.push(`Matches your target degree (${programDegree})`);
  }
  if (apiProgram.eligible) {
    score += 5;
    reasons.push("You're eligible now");
  }
  if (apiProgram.scholarship) {
    score += 5;
    reasons.push("Scholarship available");
  }
  if (apiProgram.internship) {
    score += 5;
    reasons.push("Internship pathway");
  }

  if (reasons.length === 0) {
    reasons.push(programCountry ? `Program in ${programCountry}` : "Program in recruiter catalog");
  }

  return {
    matchScore: Math.min(score, 99),
    fitReasons: reasons.slice(0, 3),
  };
}

function normalizeProgram(apiProgram, currentUser) {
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

  const { matchScore, fitReasons } = computeFit(apiProgram, currentUser);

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
    duration: `${years} year${years === 1 ? "" : "s"} ${months} month${months === 1 ? "" : "s"}`,
    intake: apiProgram.intake_term || "TBD",
    deadline: apiProgram.deadline || "TBD",
    rankingBand: apiProgram.ranking_band || "N/A",
    scholarship: Boolean(apiProgram.scholarship),
    internship: Boolean(apiProgram.internship),
    minGpa: Number(apiProgram.min_gpa || 0),
    englishRequirement: apiProgram.english_requirement || "N/A",
    eligible: Boolean(apiProgram.eligible),
    matchScore,
    fitReasons,
    cautions: [],
  };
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
 * Route lists are UX/navigation guards only. Real enforcement is on the API (e.g. recruiter endpoints use
 * `require_role`); a crafted URL must not grant data access without a valid session and role.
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
      "/recruiter/postings",
    ];
  }

  if (role === "recruiter") {
    return ["/discovery", "/shortlist", "/compare", "/applications", "/applications/:appId", "/timeline", "/documents", "/planning", "/profile", "/users", "/templates", "/governance", "/analytics"];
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
    "/profile",
    "/university-profile",
    "/programs",
    "/change-history",
    "/applicants",
    "/listings",
    "/inbox",
    "/inbox/:applicationId",
    "/settings",
    "/recruiter/postings",
  ];
}

function studentRoutes(currentUser, studentPrograms, shortlistedIds, comparedIds, onToggleShortlist, onToggleCompare) {
  const shortlistedPrograms = studentPrograms.filter((program) => shortlistedIds.includes(program.id));
  const comparedPrograms = shortlistedPrograms.filter((program) => comparedIds.includes(program.id));

  return [
    {
      path: "/",
      label: "Dashboard",
      element: <DashboardPage currentUser={currentUser} />,
    },
    {
      path: "/discovery",
      label: "Discovery",
      element: (
        <DiscoveryPage
          currentUser={currentUser}
          programs={studentPrograms}
          shortlistedIds={shortlistedIds}
          comparedIds={comparedIds}
          onToggleShortlist={onToggleShortlist}
          onToggleCompare={onToggleCompare}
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
          onToggleShortlist={onToggleShortlist}
          onToggleCompare={onToggleCompare}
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
      element: <ApplicationsPage shortlistedPrograms={shortlistedPrograms} />,
    },
    {
      path: "/planning",
      label: "Planning",
      element: <PlanningPage />,
    },
    {
      path: "/profile",
      label: "Profile",
      element: <ProfilePage profile={currentUser} onProfileChange={() => {}} onLogout={() => {}} />,
    },
  ];
}

function recruiterRoutes(currentUser, handleLogout, setTheme, setCurrentUser, theme) {
  return [
    {
      path: "/",
      label: "Dashboard",
      element: <RecruiterDashboardPage currentUser={currentUser} />,
    },
    {
      path: "/listings",
      label: "My listings",
      element: <RecruiterMyListingsPage currentUser={currentUser} />,
    },
    {
      path: "/programs/:listingId",
      navTo: "/programs/new",
      navMatchPrefix: "/programs",
      label: "Listing editor",
      element: <RecruiterProgramSettingsPage currentUser={currentUser} />,
    },
    {
      path: "/inbox",
      label: "Applications",
      element: <RecruiterInboxPage currentUser={currentUser} />,
    },
    {
      path: "/settings",
      label: "Settings",
      element: <RecruiterSettingsPage currentUser={currentUser} />,
    },
    {
      path: "/profile",
      label: "Profile",
      element: (
        <ProfilePage
          profile={currentUser}
          onProfileChange={setCurrentUser}
          onLogout={handleLogout}
          theme={theme}
          onToggleTheme={() => setTheme((currentTheme) => (currentTheme === "bright" ? "dark" : "bright"))}
        />
      ),
    },
  ];
}

function adminRoutes(currentUser, handleLogout, setCurrentUser) {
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
      path: "/profile",
      label: "Profile",
      element: <ProfilePage profile={currentUser} onProfileChange={setCurrentUser} onLogout={handleLogout} />,
    },
  ];
}

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_STORAGE_KEY) || "bright");
  const [authState, setAuthState] = useState("loading");
  const [currentUser, setCurrentUser] = useState(null);
  const [studentDataState, setStudentDataState] = useState("idle");
  const [studentPrograms, setStudentPrograms] = useState([]);
  const [studentShortlistedIds, setStudentShortlistedIds] = useState([]);
  const [comparedIds, setComparedIds] = useState([]);
  const [studentError, setStudentError] = useState("");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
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

    restoreSession();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (currentUser?.role !== "student") {
      setStudentPrograms([]);
      setStudentShortlistedIds([]);
      setComparedIds([]);
      setStudentDataState("idle");
      setStudentError("");
      return;
    }

    let active = true;

    async function refreshStudentData() {
      setStudentDataState("loading");
      setStudentError("");

      try {
        const [programData, overview] = await Promise.all([getPrograms(), getApplicationsOverview()]);
        if (!active) return;

        const programs = (programData.programs || []).map((apiProgram) => normalizeProgram(apiProgram, currentUser));
        const shortlisted = overview.shortlisted || [];
        const shortlistedIds = shortlisted.map((program) => program.id);

        setStudentPrograms(programs);
        setStudentShortlistedIds(shortlistedIds);
        setComparedIds((current) => current.filter((id) => shortlistedIds.includes(id)).slice(0, 4));
        setStudentDataState("ready");
      } catch (error) {
        if (!active) return;
        setStudentError(error.message || "Failed to load student data.");
        setStudentDataState("error");
      }
    }

    refreshStudentData();

    return () => {
      active = false;
    };
  }, [currentUser]);

  async function handleAuthenticated(profile) {
    setCurrentUser(profile);
    setAuthState("ready");
  }

  async function handleLogout() {
    try {
      await logout();
    } catch {
      // Clear local UI state even if the server session is already gone.
    }

    setCurrentUser(null);
    setStudentPrograms([]);
    setStudentShortlistedIds([]);
    setComparedIds([]);
    setStudentDataState("idle");
    setStudentError("");
  }

  async function handleToggleShortlist(programId) {
    if (currentUser?.role !== "student") return;

    try {
      if (studentShortlistedIds.includes(programId)) {
        await removeFromShortlist(programId);
        setStudentShortlistedIds((current) => current.filter((id) => id !== programId));
        setComparedIds((current) => current.filter((id) => id !== programId));
      } else {
        await addToShortlist(programId);
        setStudentShortlistedIds((current) => [...current, programId]);
      }
    } catch (error) {
      setStudentError(error.message || "Failed to update shortlist.");
      setStudentDataState("error");
    }
  }

  function handleToggleCompare(programId) {
    setComparedIds((current) => {
      if (current.includes(programId)) {
        return current.filter((id) => id !== programId);
      }
      if (current.length >= 4) {
        return current;
      }
      return [...current, programId];
    });
  }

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

  const routes =
    currentUser.role === "student"
      ? studentRoutes(
          currentUser,
          studentPrograms,
          studentShortlistedIds,
          comparedIds,
          handleToggleShortlist,
          handleToggleCompare,
        ).map((route) =>
          route.path === "/profile"
            ? {
                ...route,
                element: <ProfilePage profile={currentUser} onProfileChange={setCurrentUser} onLogout={handleLogout} />,
              }
            : route,
        )
      : currentUser.role === "recruiter"
        ? recruiterRoutes(currentUser, handleLogout, setTheme, setCurrentUser, theme)
        : adminRoutes(currentUser, handleLogout, setCurrentUser);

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
        {currentUser.role === "recruiter" ? (
          <>
            <Route path="/programs" element={<Navigate to="/programs/new" replace />} />
            <Route path="/recruiter/postings" element={<RecruiterApplicationDetailsPage currentUser={currentUser} />} />
            <Route path="/inbox/:applicationId" element={<RecruiterApplicantDetailPage />} />
          </>
        ) : null}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

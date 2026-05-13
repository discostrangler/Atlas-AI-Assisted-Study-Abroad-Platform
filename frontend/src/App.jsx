import { useEffect, useMemo, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { getCurrentProfile, logout } from "./api/profileApi";
import { addToShortlist, getApplicationsOverview, getPrograms, removeFromShortlist } from "./api/trackingApi";
import MainLayout from "./layouts/MainLayout";
import AccessDeniedPage from "./pages/AccessDeniedPage";
import AdminUsersPage from "./pages/AdminUsersPage";
import AlertsPage from "./pages/AlertsPage";
import ApplicationDetailPage from "./pages/ApplicationDetailPage";
import ApplicationsPage from "./pages/ApplicationsPage";
import AuthPage from "./pages/AuthPage";
import CalendarSyncPage from "./pages/CalendarSyncPage";
import ComparePage from "./pages/ComparePage";
import CostComparisonPage from "./pages/CostComparisonPage";
import DiscoveryPage from "./pages/DiscoveryPage";
import OfferComparisonPage from "./pages/OfferComparisonPage";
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
import RequirementTemplatesPage from "./pages/RequirementTemplatesPage";
import ShortlistPage from "./pages/ShortlistPage";

const THEME_STORAGE_KEY = "atlas-theme";

function getInitialTheme() {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) || "bright";
  } catch {
    return "bright";
  }
}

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

function blockedPathsForRole(role) {
  if (role === "student") {
    return [
      "/users",
      "/programs",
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
    return [
      "/discovery",
      "/shortlist",
      "/compare",
      "/applications",
      "/applications/:appId",
      "/timeline",
      "/documents",
      "/planning",
      "/alerts",
      "/offers",
      "/cost",
      "/calendar",
      "/profile",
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
    "/alerts",
    "/offers",
    "/cost",
    "/calendar",
    "/listings",
    "/inbox",
    "/inbox/:applicationId",
    "/settings",
    "/recruiter/postings",
  ];
}

function pathIsBlocked(pathname, blockedPaths) {
  return blockedPaths.some((blockedPath) => {
    if (blockedPath.includes("/:")) {
      const basePath = blockedPath.split("/:")[0];
      return pathname === basePath || pathname.startsWith(`${basePath}/`);
    }
    return pathname === blockedPath;
  });
}

function createStudentRoutes({
  currentUser,
  shortlistedPrograms,
  comparedPrograms,
  studentPrograms,
  studentShortlistedIds,
  comparedIds,
  onToggleShortlist,
  onToggleCompare,
  availableToAdd,
  onProfileChange,
  onLogout,
}) {
  return [
    {
      path: "/",
      hideFromNav: true,
      element: <Navigate to="/discovery" replace />,
    },
    {
      path: "/discovery",
      label: "Discovery",
      element: (
        <DiscoveryPage
          currentUser={currentUser}
          programs={studentPrograms}
          shortlistedIds={studentShortlistedIds}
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
      element: (
        <ApplicationsPage
          shortlistedPrograms={shortlistedPrograms}
          availableToAdd={availableToAdd}
          onToggleShortlist={onToggleShortlist}
        />
      ),
    },
    {
      path: "/planning",
      label: "Planning",
      element: <PlanningPage />,
    },
    {
      path: "/alerts",
      label: "Alerts",
      inOverflow: true,
      element: <AlertsPage />,
    },
    {
      path: "/offers",
      label: "Offers",
      inOverflow: true,
      element: <OfferComparisonPage />,
    },
    {
      path: "/cost",
      label: "Cost",
      inOverflow: true,
      element: <CostComparisonPage />,
    },
    {
      path: "/calendar",
      label: "Calendar",
      inOverflow: true,
      element: <CalendarSyncPage />,
    },
    {
      path: "/profile",
      label: "Profile",
      element: <ProfilePage profile={currentUser} onProfileChange={onProfileChange} onLogout={onLogout} />,
    },
  ];
}

function createRecruiterRoutes({ currentUser, onProfileChange, onLogout, theme, onToggleTheme }) {
  return [
    {
      path: "/",
      label: "Dashboard",
      element: <RecruiterDashboardPage currentUser={currentUser} />,
    },
    {
      path: "/listings",
      label: "Listings",
      element: <RecruiterMyListingsPage currentUser={currentUser} />,
    },
    {
      path: "/programs/:listingId",
      navTo: "/programs/new",
      navMatchPrefix: "/programs",
      label: "Editor",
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
          onProfileChange={onProfileChange}
          onLogout={onLogout}
          theme={theme}
          onToggleTheme={onToggleTheme}
        />
      ),
    },
  ];
}

function createAdminRoutes({ currentUser, onProfileChange, onLogout }) {
  return [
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
      element: <RequirementTemplatesPage />,
    },
    {
      path: "/profile",
      label: "Profile",
      element: <ProfilePage profile={currentUser} onProfileChange={onProfileChange} onLogout={onLogout} />,
    },
  ];
}

export default function App() {
  const location = useLocation();
  const [theme, setTheme] = useState(getInitialTheme);
  const [authState, setAuthState] = useState("loading");
  const [currentUser, setCurrentUser] = useState(null);
  const [studentPrograms, setStudentPrograms] = useState([]);
  const [studentShortlistedIds, setStudentShortlistedIds] = useState([]);
  const [availableToAdd, setAvailableToAdd] = useState([]);
  const [comparedIds, setComparedIds] = useState([]);
  const [studentDataState, setStudentDataState] = useState("idle");
  const [studentError, setStudentError] = useState("");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {}
  }, [theme]);

  useEffect(() => {
    let ignore = false;

    async function loadSession() {
      setAuthState("loading");
      try {
        const profile = await getCurrentProfile();
        if (!ignore) {
          setCurrentUser(profile);
        }
      } catch {
        if (!ignore) {
          setCurrentUser(null);
        }
      } finally {
        if (!ignore) {
          setAuthState("ready");
        }
      }
    }

    loadSession();

    return () => {
      ignore = true;
    };
  }, []);

  async function refreshStudentData({ silent = false } = {}) {
    if (!currentUser || currentUser.role !== "student") {
      return;
    }

    if (!silent) {
      setStudentDataState("loading");
    }
    setStudentError("");

    try {
      const [programPayload, overviewPayload] = await Promise.all([getPrograms(), getApplicationsOverview()]);
      const normalizedPrograms = (programPayload.programs || []).map((apiProgram) =>
        normalizeProgram(apiProgram, currentUser),
      );
      const shortlistIds = (overviewPayload.shortlisted || []).map((program) => program.id);

      setStudentPrograms(normalizedPrograms);
      setStudentShortlistedIds(shortlistIds);
      setAvailableToAdd(overviewPayload.available_to_add || []);
      setComparedIds((currentComparedIds) =>
        currentComparedIds.filter((programId) => shortlistIds.includes(programId)).slice(0, 4),
      );
      setStudentDataState("ready");
    } catch (error) {
      setStudentError(error.message || "Failed to load student data.");
      setStudentDataState("error");
    }
  }

  useEffect(() => {
    if (currentUser?.role === "student") {
      refreshStudentData();
      return;
    }

    setStudentPrograms([]);
    setStudentShortlistedIds([]);
    setAvailableToAdd([]);
    setComparedIds([]);
    setStudentDataState("idle");
    setStudentError("");
  }, [currentUser?.id, currentUser?.role]);

  async function toggleShortlist(programId) {
    if (!currentUser || currentUser.role !== "student") {
      return;
    }

    const wasShortlisted = studentShortlistedIds.includes(programId);
    const previousIds = studentShortlistedIds;
    const nextIds = wasShortlisted
      ? studentShortlistedIds.filter((id) => id !== programId)
      : [...studentShortlistedIds, programId];

    setStudentShortlistedIds(nextIds);
    if (wasShortlisted) {
      setComparedIds((currentComparedIds) => currentComparedIds.filter((id) => id !== programId));
    }

    try {
      if (wasShortlisted) {
        await removeFromShortlist(programId);
      } else {
        await addToShortlist(programId);
      }
    } catch (error) {
      setStudentShortlistedIds(previousIds);
      setStudentError(error.message || "Unable to update shortlist.");
    }
  }

  function toggleCompare(programId) {
    setComparedIds((currentComparedIds) => {
      if (currentComparedIds.includes(programId)) {
        return currentComparedIds.filter((id) => id !== programId);
      }
      if (currentComparedIds.length >= 4) {
        return currentComparedIds;
      }
      return [...currentComparedIds, programId];
    });
  }

  function handleAuthenticated(profile) {
    setCurrentUser(profile);
    setAuthState("ready");
  }

  async function handleLogout() {
    try {
      await logout();
    } catch {}

    setCurrentUser(null);
    setStudentPrograms([]);
    setStudentShortlistedIds([]);
    setAvailableToAdd([]);
    setComparedIds([]);
    setStudentDataState("idle");
    setStudentError("");
  }

  const toggleTheme = () => setTheme((currentTheme) => (currentTheme === "bright" ? "dark" : "bright"));

  const shortlistedPrograms = useMemo(
    () => studentPrograms.filter((program) => studentShortlistedIds.includes(program.id)),
    [studentPrograms, studentShortlistedIds],
  );

  const comparedPrograms = useMemo(
    () => shortlistedPrograms.filter((program) => comparedIds.includes(program.id)),
    [shortlistedPrograms, comparedIds],
  );

  const routes = useMemo(() => {
    if (currentUser?.role === "student") {
      return createStudentRoutes({
        currentUser,
        shortlistedPrograms,
        comparedPrograms,
        studentPrograms,
        studentShortlistedIds,
        comparedIds,
        onToggleShortlist: toggleShortlist,
        onToggleCompare: toggleCompare,
        availableToAdd,
        onProfileChange: setCurrentUser,
        onLogout: handleLogout,
      });
    }

    if (currentUser?.role === "recruiter") {
      return createRecruiterRoutes({
        currentUser,
        onProfileChange: setCurrentUser,
        onLogout: handleLogout,
        theme,
        onToggleTheme: toggleTheme,
      });
    }

    return createAdminRoutes({
      currentUser,
      onProfileChange: setCurrentUser,
      onLogout: handleLogout,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    availableToAdd,
    comparedIds,
    comparedPrograms,
    currentUser,
    shortlistedPrograms,
    studentPrograms,
    studentShortlistedIds,
    theme,
  ]);

  const shouldSendToAccessDenied =
    currentUser && location.pathname !== "/access-denied"
      ? pathIsBlocked(location.pathname, blockedPathsForRole(currentUser.role))
      : false;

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
        onToggleTheme={toggleTheme}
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
        element={(
          <MainLayout
            routes={routes}
            currentUser={currentUser}
            theme={theme}
            onToggleTheme={toggleTheme}
            onLogout={handleLogout}
          />
        )}
      >
        {routes.map((route) => (
          <Route key={route.path} path={route.path} element={route.element} />
        ))}
        <Route path="/access-denied" element={<AccessDeniedPage currentUser={currentUser} />} />
        {currentUser.role === "admin" ? <Route path="/" element={<Navigate to="/users" replace />} /> : null}
        {currentUser.role === "student" ? <Route path="/applications/:appId" element={<ApplicationDetailPage />} /> : null}
        {currentUser.role === "recruiter" ? (
          <>
            <Route path="/programs" element={<Navigate to="/programs/new" replace />} />
            <Route path="/recruiter/postings" element={<RecruiterApplicationDetailsPage currentUser={currentUser} />} />
            <Route path="/inbox/:applicationId" element={<RecruiterApplicantDetailPage />} />
          </>
        ) : null}
        <Route path="*" element={<Navigate to={shouldSendToAccessDenied ? "/access-denied" : "/"} replace />} />
      </Route>
    </Routes>
  );
}

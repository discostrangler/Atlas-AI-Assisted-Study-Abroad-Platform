import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import ApplicationDetailPage from "./pages/ApplicationDetailPage";
import ApplicationsPage from "./pages/ApplicationsPage";
import { useState } from "react";
import ComparePage from "./pages/ComparePage";
import { mockPrograms } from "./data/mockPrograms";
import DashboardPage from "./pages/DashboardPage";
import DiscoveryPage from "./pages/DiscoveryPage";
import PlanningPage from "./pages/PlanningPage";
import ProfilePage from "./pages/ProfilePage";
import ShortlistPage from "./pages/ShortlistPage";

const routes = [
  { path: "/", label: "Overview", element: <DashboardPage /> },
  { path: "/applications", label: "Applications", element: <ApplicationsPage /> },
  { path: "/profile", label: "Profile", element: <ProfilePage /> },
  { path: "/discovery", label: "Discovery", element: <DiscoveryPage /> },
  { path: "/shortlist", label: "Shortlist", element: <ShortlistPage /> },
  { path: "/planning", label: "Planning", element: <PlanningPage /> },
];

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

export default function App() {
  const [shortlistedIds, setShortlistedIds] = useState(["tud-ds", "utwente-cs"]);
  const [comparedIds, setComparedIds] = useState(["tud-ds", "ubc-mscs"]);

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

  const routes = [
    { path: "/", label: "Overview", element: <DashboardPage /> },
    { path: "/profile", label: "Profile", element: <ProfilePage /> },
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
    { path: "/planning", label: "Planning", element: <PlanningPage /> },
  ];

  return (
    <Routes>
      <Route element={<MainLayout routes={routes} />}>
        {routes.map((route) => (
          <Route key={route.path} path={route.path} element={route.element} />
        ))}
        <Route path="/applications/:appId" element={<ApplicationDetailPage />} />
        <Route path="/timeline" element={<TimelineRedirect />} />
        <Route path="/documents" element={<DocumentsRedirect />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

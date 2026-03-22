import { Navigate, Route, Routes } from "react-router-dom";
import { useState } from "react";
import MainLayout from "./layouts/MainLayout";
import ComparePage from "./pages/ComparePage";
import { mockPrograms } from "./data/mockPrograms";
import DashboardPage from "./pages/DashboardPage";
import DiscoveryPage from "./pages/DiscoveryPage";
import PlanningPage from "./pages/PlanningPage";
import ProfilePage from "./pages/ProfilePage";
import ShortlistPage from "./pages/ShortlistPage";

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
        <Route path="/applications" element={<Navigate to="/planning" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

import { Navigate, Route, Routes } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import ApplicationsPage from "./pages/ApplicationsPage";
import DashboardPage from "./pages/DashboardPage";
import DiscoveryPage from "./pages/DiscoveryPage";
import PlanningPage from "./pages/PlanningPage";
import ProfilePage from "./pages/ProfilePage";
import ShortlistPage from "./pages/ShortlistPage";

const routes = [
  { path: "/", label: "Overview", element: <DashboardPage /> },
  { path: "/applications", label: "Applications", element: <ApplicationsPage /> },
  { path: "/timeline", label: "Timeline", external: "/timeline" },
  { path: "/documents", label: "Documents", external: "/documents" },
  { path: "/profile", label: "Profile", element: <ProfilePage /> },
  { path: "/discovery", label: "Discovery", element: <DiscoveryPage /> },
  { path: "/shortlist", label: "Shortlist", element: <ShortlistPage /> },
  { path: "/planning", label: "Planning", element: <PlanningPage /> },
];

const trackNav = [
  { path: "/applications", label: "Applications", element: <ApplicationsPage /> },
  { path: "/timeline", label: "Timeline", external: "/timeline" },
  { path: "/documents", label: "Documents", external: "/documents" },
];

export default function App() {
  return (
    <Routes>
      <Route
        element={
          <MainLayout
            routes={routes}
            trackRoutes={trackNav}
          />
        }
      >
        {routes.filter((r) => !r.external).map((route) => (
          <Route key={route.path} path={route.path} element={route.element} />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

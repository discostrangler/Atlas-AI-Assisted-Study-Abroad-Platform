import { Navigate, Route, Routes } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import ApplicationsPage from "./pages/ApplicationsPage";
import DashboardPage from "./pages/DashboardPage";
import DiscoveryPage from "./pages/DiscoveryPage";
import ProfilePage from "./pages/ProfilePage";
import ShortlistPage from "./pages/ShortlistPage";

const routes = [
  { path: "/", label: "Overview", element: <DashboardPage /> },
  { path: "/profile", label: "Profile", element: <ProfilePage /> },
  { path: "/discovery", label: "Discovery", element: <DiscoveryPage /> },
  { path: "/shortlist", label: "Shortlist", element: <ShortlistPage /> },
  { path: "/applications", label: "Applications", element: <ApplicationsPage /> },
];

export default function App() {
  return (
    <Routes>
      <Route element={<MainLayout routes={routes} />}>
        {routes.map((route) => (
          <Route key={route.path} path={route.path} element={route.element} />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

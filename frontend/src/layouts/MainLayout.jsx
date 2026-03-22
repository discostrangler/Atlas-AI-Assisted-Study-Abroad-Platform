import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

const THEME_STORAGE_KEY = "atlas-theme";
const TRACK_PATHS = ["/applications", "/timeline", "/documents"];

export default function MainLayout({ routes, trackRoutes }) {
  const location = useLocation();
  const isTrack = TRACK_PATHS.some((p) => location.pathname.startsWith(p) || location.pathname === p);
  const navItems = trackRoutes && isTrack ? trackRoutes : routes;
  const [theme, setTheme] = useState(() => {
    return window.localStorage.getItem(THEME_STORAGE_KEY) || "bright";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="brand-block">
          <span className="brand-mark">AT</span>
          <div>
            <p className="brand-name">Atlas</p>
            <p className="brand-tagline">React + FastAPI study-abroad planning workspace</p>
          </div>
        </div>

        <div className="header-actions">
          <nav className="site-nav" aria-label="Primary">
            {navItems.map((route) =>
              route.external ? (
                <a
                  key={route.path}
                  href={route.external}
                  className="nav-link"
                >
                  {route.label}
                </a>
              ) : (
                <NavLink
                  key={route.path}
                  to={route.path}
                  end={route.path === "/"}
                  className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
                >
                  {route.label}
                </NavLink>
              )
            )}
          </nav>

          <button
            type="button"
            className="theme-toggle"
            onClick={() => setTheme((currentTheme) => (currentTheme === "bright" ? "dark" : "bright"))}
            aria-label={`Switch to ${theme === "bright" ? "dark" : "bright"} theme`}
          >
            <span className="theme-toggle-label">{theme === "bright" ? "Bright" : "Dark"}</span>
            <span className="theme-toggle-track">
              <span className="theme-toggle-thumb" />
            </span>
          </button>
        </div>
      </header>

      <main className="page-content">
        <Outlet />
      </main>
    </div>
  );
}

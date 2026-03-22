import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";

const THEME_STORAGE_KEY = "gradpilot-theme";

export default function MainLayout({ routes }) {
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
          <span className="brand-mark">GP</span>
          <div>
            <p className="brand-name">GradPilot</p>
            <p className="brand-tagline">React frontend base for study-abroad planning</p>
          </div>
        </div>

        <div className="header-actions">
          <nav className="site-nav" aria-label="Primary">
            {routes.map((route) => (
              <NavLink
                key={route.path}
                to={route.path}
                end={route.path === "/"}
                className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
              >
                {route.label}
              </NavLink>
            ))}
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

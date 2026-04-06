import { NavLink, Outlet, useLocation } from "react-router-dom";

function formatRoleLabel(role) {
  if (!role) return "User";
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export default function MainLayout({ routes, currentUser, theme, onToggleTheme, onLogout }) {
  const location = useLocation();
  const displayName = currentUser?.full_name || currentUser?.email || "Signed-in user";

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="brand-block">
          <span className="brand-mark">AT</span>
          <div>
            <p className="brand-name">Atlas</p>
            <p className="brand-tagline">Study-abroad planning workspace</p>
          </div>
        </div>

        <div className="header-actions">
          <nav className="site-nav" aria-label="Primary">
            {routes.map((route) => (
              <NavLink
                key={route.path}
                to={route.navTo ?? route.path}
                end={route.navTo ? false : route.path === "/"}
                className={({ isActive }) => {
                  const byPrefix = route.navMatchPrefix && location.pathname.startsWith(route.navMatchPrefix);
                  return isActive || byPrefix ? "nav-link active" : "nav-link";
                }}
              >
                {route.label}
              </NavLink>
            ))}
          </nav>

          <div className="header-session">
            <div className="header-session-copy">
              <span className="header-session-role">{formatRoleLabel(currentUser?.role)}</span>
              <strong>{displayName}</strong>
            </div>

            <button type="button" className="button button-secondary header-logout" onClick={onLogout}>
              Log Out
            </button>
          </div>

          <button
            type="button"
            className="theme-toggle"
            onClick={onToggleTheme}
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

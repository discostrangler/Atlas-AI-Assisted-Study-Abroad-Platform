import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

function NavLinkButton({ route, location }) {
  return (
    <NavLink
      to={route.navTo ?? route.path}
      end={route.navTo ? false : route.path === "/"}
      className={({ isActive }) => {
        const byPrefix = route.navMatchPrefix && location.pathname.startsWith(route.navMatchPrefix);
        return isActive || byPrefix ? "nav-link active" : "nav-link";
      }}
    >
      {route.label}
    </NavLink>
  );
}

function OverflowMenu({ routes, location }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  const activeOverflow = routes.some(
    (r) => location.pathname === r.path || (r.navMatchPrefix && location.pathname.startsWith(r.navMatchPrefix)),
  );

  useEffect(() => {
    if (!open) return undefined;
    function onClick(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false);
    }
    function onKey(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  return (
    <div className="nav-overflow" ref={menuRef}>
      <button
        type="button"
        className={`nav-link nav-overflow-trigger${activeOverflow ? " active" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        More
        <span className={`nav-overflow-chevron${open ? " is-open" : ""}`} aria-hidden="true">▾</span>
      </button>
      {open ? (
        <div className="nav-overflow-menu" role="menu">
          {routes.map((route) => (
            <NavLink
              key={route.path}
              to={route.navTo ?? route.path}
              role="menuitem"
              className={({ isActive }) => (isActive ? "nav-overflow-item active" : "nav-overflow-item")}
            >
              {route.label}
            </NavLink>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function MainLayout({ routes, currentUser, theme, onToggleTheme, onLogout }) {
  const location = useLocation();
  const displayName = currentUser?.full_name || currentUser?.email || "Signed-in user";

  const navRoutes = routes.filter((r) => !r.hideFromNav && r.label);
  const primaryRoutes = navRoutes.filter((r) => !r.inOverflow);
  const overflowRoutes = navRoutes.filter((r) => r.inOverflow);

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
            {primaryRoutes.map((route) => (
              <NavLinkButton key={route.path} route={route} location={location} />
            ))}
            {overflowRoutes.length > 0 ? (
              <OverflowMenu routes={overflowRoutes} location={location} />
            ) : null}
          </nav>

          <div className="header-session" title={displayName}>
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

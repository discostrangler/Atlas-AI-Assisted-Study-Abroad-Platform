import { useState } from "react";
import {
  createAdminOnboarding,
  createRecruiterOnboarding,
  createStudentOnboarding,
  getCurrentProfile,
  login,
} from "../api/profileApi";
import {
  createRecruiterFormState,
  createStudentFormState,
  RecruiterForm,
  StudentForm,
} from "../components/ProfileForms";

function createAdminFormState() {
  return {
    email: "",
    full_name: "",
  };
}

export default function AuthPage({ onAuthenticated, theme, onToggleTheme }) {
  const [view, setView] = useState("login");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const [role, setRole] = useState("student");
  const [studentForm, setStudentForm] = useState(createStudentFormState());
  const [recruiterForm, setRecruiterForm] = useState(createRecruiterFormState());
  const [adminForm, setAdminForm] = useState(createAdminFormState());

  const [loginMode, setLoginMode] = useState("email");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginUserId, setLoginUserId] = useState("");

  const onboardingForm =
    role === "student" ? studentForm : role === "recruiter" ? recruiterForm : adminForm;

  function resetSignupForms(nextRole = role) {
    setStudentForm(createStudentFormState());
    setRecruiterForm(createRecruiterFormState());
    setAdminForm(createAdminFormState());
    setRole(nextRole);
  }

  function handleOnboardingChange(event) {
    const { name, value } = event.target;

    if (role === "student") {
      setStudentForm((prev) => ({ ...prev, [name]: value }));
      return;
    }

    if (role === "recruiter") {
      setRecruiterForm((prev) => ({ ...prev, [name]: value }));
      return;
    }

    setAdminForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleStudentDegreeToggle(degree) {
    setStudentForm((prev) => {
      const current = prev.target_degrees || [];
      const next = current.includes(degree) ? current.filter((item) => item !== degree) : [...current, degree];
      return { ...prev, target_degrees: next };
    });
  }

  async function handleSignUp(event) {
    event.preventDefault();
    setError("");
    setStatus("Creating account...");

    try {
      let profile;
      if (role === "student") {
        profile = await createStudentOnboarding({ ...studentForm, role: "student" });
      } else if (role === "recruiter") {
        profile = await createRecruiterOnboarding({ ...recruiterForm, role: "recruiter" });
      } else {
        profile = await createAdminOnboarding({ ...adminForm, role: "admin" });
      }

      onAuthenticated(profile);
    } catch (err) {
      setError(err.message);
      setStatus("");
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    setError("");
    setStatus("Signing in...");

    try {
      const payload = loginMode === "email" ? { email: loginEmail } : { user_id: Number(loginUserId) };
      await login(payload);
      const current = await getCurrentProfile();
      onAuthenticated(current);
    } catch (err) {
      setError(err.message);
      setStatus("");
    }
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="brand-block">
          <span className="brand-mark">AT</span>
          <div>
            <p className="brand-name">Atlas</p>
            <p className="brand-tagline">Role-based study-abroad workspace</p>
          </div>
        </div>

        <div className="header-actions">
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
        <section className="auth-shell-grid">
          <section className="page-hero auth-hero">
            <div>
              <p className="eyebrow">Access</p>
              <h1>Sign in before entering any workspace</h1>
              <p className="page-summary">
                Atlas now opens on authentication first. Applicant, recruiter, and admin users each land in
                their own role-specific home and navigation after sign-in.
              </p>
            </div>
          </section>

          <section className="planner-panel auth-panel">
            <div className="profile-auth-switch" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                className={view === "login" ? "profile-auth-tab active" : "profile-auth-tab"}
                onClick={() => {
                  setError("");
                  setView("login");
                }}
              >
                Log In
              </button>
              <button
                type="button"
                className={view === "signup" ? "profile-auth-tab active" : "profile-auth-tab"}
                onClick={() => {
                  setError("");
                  setView("signup");
                }}
              >
                Sign Up
              </button>
            </div>

            {status ? <section className="planner-banner">{status}</section> : null}
            {error ? <section className="planner-banner planner-banner-error">{error}</section> : null}

            {view === "signup" ? (
              <form onSubmit={handleSignUp} className="applications-upload-form profile-form-surface">
                <div className="applications-upload-form-row profile-form-grid-tight">
                  <label>
                    Role
                    <select
                      value={role}
                      onChange={(event) => {
                        setError("");
                        resetSignupForms(event.target.value);
                      }}
                    >
                      <option value="student">student</option>
                      <option value="recruiter">recruiter</option>
                      <option value="admin">admin</option>
                    </select>
                  </label>

                  <label>
                    Email
                    <input name="email" type="email" value={onboardingForm.email} onChange={handleOnboardingChange} required />
                  </label>

                  <label>
                    Full name
                    <input name="full_name" value={onboardingForm.full_name} onChange={handleOnboardingChange} required />
                  </label>
                </div>

                {role === "student" ? (
                  <div className="applications-upload-form-row profile-form-grid-tight">
                    <StudentForm
                      form={studentForm}
                      onChange={handleOnboardingChange}
                      onToggleDegree={handleStudentDegreeToggle}
                      suffix="-signup"
                    />
                  </div>
                ) : null}

                {role === "recruiter" ? (
                  <div className="applications-upload-form-row profile-form-grid-tight">
                    <RecruiterForm form={recruiterForm} onChange={handleOnboardingChange} />
                  </div>
                ) : null}

                {role === "admin" ? (
                  <section className="placeholder-note">
                    <strong>Admin setup</strong>
                    <p>The admin workspace is scaffolded so role-based routing exists now. Functional admin tools still need to be built.</p>
                  </section>
                ) : null}

                <button type="submit" className="button profile-action-button">
                  Sign Up
                </button>
              </form>
            ) : null}

            {view === "login" ? (
              <form onSubmit={handleLogin} className="applications-upload-form profile-form-surface">
                <div className="profile-auth-switch-inline" role="tablist" aria-label="Login identifier">
                  <button
                    type="button"
                    className={loginMode === "email" ? "profile-auth-tab active" : "profile-auth-tab"}
                    onClick={() => setLoginMode("email")}
                  >
                    Email
                  </button>
                  <button
                    type="button"
                    className={loginMode === "user_id" ? "profile-auth-tab active" : "profile-auth-tab"}
                    onClick={() => setLoginMode("user_id")}
                  >
                    User ID
                  </button>
                </div>

                <div className="applications-upload-form-row profile-form-grid-tight">
                  {loginMode === "email" ? (
                    <label>
                      Email
                      <input type="email" value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} required />
                    </label>
                  ) : (
                    <label>
                      User ID
                      <input
                        type="number"
                        min="1"
                        value={loginUserId}
                        onChange={(event) => setLoginUserId(event.target.value)}
                        required
                      />
                    </label>
                  )}
                </div>

                <button type="submit" className="button profile-action-button">
                  Log In
                </button>
              </form>
            ) : null}
          </section>
        </section>
      </main>
    </div>
  );
}

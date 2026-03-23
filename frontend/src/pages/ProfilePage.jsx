import { useEffect, useMemo, useState } from "react";
import PageHero from "../components/PageHero";
import { COUNTRIES } from "../data/countries";
import {
  createRecruiterOnboarding,
  createStudentOnboarding,
  getCurrentProfile,
  login,
  logout,
  updateProfile,
  uploadProfilePhoto,
} from "../api/profileApi";

const CURRENT_EDUCATION_OPTIONS = [
  "Primary School",
  "Middle School",
  "High School",
  "Bachelor",
  "Master",
  "PhD",
  "Postdoctoral",
  "Other",
];

const TARGET_DEGREE_OPTIONS = ["Bachelor's", "Master's", "Doctorate (PhD)", "Postdoctoral", "Other"];

function createStudentFormState() {
  return {
    email: "",
    full_name: "",
    citizenship: "",
    current_education: "",
    target_country: "",
    target_degrees: [],
  };
}

function createRecruiterFormState() {
  return {
    email: "",
    full_name: "",
    university_name: "",
    job_title: "",
    department: "",
    work_email: "",
  };
}

function DegreeMultiSelect({ value, onToggle }) {
  return (
    <div className="degree-picker" role="group" aria-label="Target degrees">
      {TARGET_DEGREE_OPTIONS.map((item) => (
        <button
          key={item}
          type="button"
          className={value.includes(item) ? "degree-chip active" : "degree-chip"}
          onClick={() => onToggle(item)}
        >
          {item}
        </button>
      ))}
    </div>
  );
}

function StudentForm({ form, onChange, onToggleDegree, suffix = "" }) {
  return (
    <>
      <label>
        Citizenship
        <select name="citizenship" value={form.citizenship} onChange={onChange} required>
          <option value="">Select country</option>
          {COUNTRIES.map((item) => (
            <option key={`citizenship-${item.code}${suffix}`} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        Current education
        <select name="current_education" value={form.current_education} onChange={onChange} required>
          <option value="">Select education level</option>
          {CURRENT_EDUCATION_OPTIONS.map((item) => (
            <option key={`education-${item}${suffix}`} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>

      <label>
        Target country
        <select name="target_country" value={form.target_country} onChange={onChange} required>
          <option value="">Select country</option>
          {COUNTRIES.map((item) => (
            <option key={`target-country-${item.code}${suffix}`} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>
      </label>

      <label className="degree-picker-label">
        Target degrees (multi-select)
        <DegreeMultiSelect value={form.target_degrees || []} onToggle={onToggleDegree} />
      </label>
    </>
  );
}

function RecruiterForm({ form, onChange }) {
  return (
    <>
      <label>
        University name
        <input name="university_name" value={form.university_name} onChange={onChange} required />
      </label>

      <label>
        Job title
        <input name="job_title" value={form.job_title} onChange={onChange} />
      </label>

      <label>
        Department
        <input name="department" value={form.department} onChange={onChange} />
      </label>

      <label>
        Work email
        <input name="work_email" type="email" value={form.work_email} onChange={onChange} />
      </label>
    </>
  );
}

function buildEditDraft(profile) {
  if (!profile) return {};

  const base = {
    full_name: profile.full_name || "",
    email: profile.email || "",
  };

  if (profile.role === "student") {
    return {
      ...base,
      citizenship: profile.profile?.citizenship || "",
      current_education: profile.profile?.current_education || "",
      target_country: profile.profile?.target_country || "",
      target_degrees: profile.profile?.target_degrees || [],
    };
  }

  return {
    ...base,
    university_name: profile.profile?.university_name || "",
    job_title: profile.profile?.job_title || "",
    department: profile.profile?.department || "",
    work_email: profile.profile?.work_email || "",
  };
}

function buildPatchPayload(profile, draft) {
  if (!profile) return {};

  const payload = {
    full_name: draft.full_name,
    email: draft.email,
  };

  if (profile.role === "student") {
    payload.citizenship = draft.citizenship;
    payload.current_education = draft.current_education;
    payload.target_country = draft.target_country;
    payload.target_degrees = draft.target_degrees || [];
  } else {
    payload.university_name = draft.university_name;
    payload.job_title = draft.job_title;
    payload.department = draft.department;
    payload.work_email = draft.work_email;
  }

  return payload;
}

export default function ProfilePage() {
  const [view, setView] = useState("loading");
  const [status, setStatus] = useState("Checking account session...");
  const [error, setError] = useState("");
  const [profileResult, setProfileResult] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState({});

  const [role, setRole] = useState("student");
  const [studentForm, setStudentForm] = useState(createStudentFormState());
  const [recruiterForm, setRecruiterForm] = useState(createRecruiterFormState());

  const [loginMode, setLoginMode] = useState("email");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginUserId, setLoginUserId] = useState("");

  const [photoFile, setPhotoFile] = useState(null);
  const [photoUploading, setPhotoUploading] = useState(false);

  const onboardingForm = role === "student" ? studentForm : recruiterForm;

  const profileSummary = useMemo(() => {
    if (!profileResult) return null;

    const rows = [
      ["User ID", profileResult.id],
      ["Email", profileResult.email],
      ["Full name", profileResult.full_name],
      ["Role", profileResult.role],
    ];

    if (profileResult.role === "student") {
      rows.push(["Citizenship", profileResult.profile?.citizenship || ""]);
      rows.push(["Current education", profileResult.profile?.current_education || ""]);
      rows.push(["Target country", profileResult.profile?.target_country || ""]);
      rows.push(["Target degrees", (profileResult.profile?.target_degrees || []).join(" ")]);
    } else {
      rows.push(["University", profileResult.profile?.university_name || ""]);
      rows.push(["Job title", profileResult.profile?.job_title || ""]);
      rows.push(["Department", profileResult.profile?.department || ""]);
      rows.push(["Work email", profileResult.profile?.work_email || ""]);
    }

    return rows;
  }, [profileResult]);

  function resetSignupForms() {
    setStudentForm(createStudentFormState());
    setRecruiterForm(createRecruiterFormState());
  }

  function openSignUp() {
    setError("");
    resetSignupForms();
    setView("signup");
  }

  async function loadCurrentProfile({ onUnauthorizedView = "login" } = {}) {
    try {
      const current = await getCurrentProfile();
      setProfileResult(current);
      setIsEditing(false);
      setView("profile");
      return current;
    } catch {
      setProfileResult(null);
      setIsEditing(false);
      setView(onUnauthorizedView);
      return null;
    }
  }

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const current = await loadCurrentProfile({ onUnauthorizedView: "login" });
      if (!active) return;
      if (current) {
        setStatus(`Welcome back, ${current.full_name || current.email}`);
      } else {
        setStatus("");
      }
    }

    bootstrap();

    return () => {
      active = false;
    };
  }, []);

  function handleOnboardingChange(event) {
    const { name, value } = event.target;
    if (role === "student") {
      setStudentForm((prev) => ({ ...prev, [name]: value }));
      return;
    }
    setRecruiterForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleStudentDegreeToggle(mode, degree) {
    const setter = mode === "edit" ? setEditDraft : setStudentForm;
    setter((prev) => {
      const current = prev.target_degrees || [];
      const next = current.includes(degree) ? current.filter((item) => item !== degree) : [...current, degree];
      return { ...prev, target_degrees: next };
    });
  }

  function handleEditChange(event) {
    const { name, value } = event.target;
    setEditDraft((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSignUp(event) {
    event.preventDefault();
    setError("");
    setStatus("Creating account...");

    try {
      if (role === "student") {
        await createStudentOnboarding({ ...studentForm, role: "student" });
      } else {
        await createRecruiterOnboarding({ ...recruiterForm, role: "recruiter" });
      }

      const current = await loadCurrentProfile({ onUnauthorizedView: "login" });
      if (current) {
        setStatus(`Account created for ${current.full_name || current.email}`);
      }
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
      const current = await loadCurrentProfile({ onUnauthorizedView: "login" });
      if (current) {
        setStatus(`Signed in as ${current.full_name || current.email}`);
      }
    } catch (err) {
      setError(err.message === "User not found" ? "User不存在" : err.message);
      setStatus("");
    }
  }

  async function handleSaveEdit(event) {
    event.preventDefault();
    if (!profileResult) return;

    setError("");
    setStatus("Saving profile changes...");

    try {
      const updated = await updateProfile(profileResult.id, buildPatchPayload(profileResult, editDraft));
      setProfileResult(updated);
      setIsEditing(false);
      setStatus(`Profile #${updated.id} updated`);
    } catch (err) {
      setError(err.message);
      setStatus("");
    }
  }

  async function handleUploadPhoto(event) {
    event.preventDefault();
    if (!profileResult || !photoFile) return;

    setError("");
    setPhotoUploading(true);
    setStatus("Uploading photo...");

    try {
      const result = await uploadProfilePhoto(profileResult.id, photoFile);
      setProfileResult((prev) => ({ ...prev, photo_url: result.photo_url }));
      setPhotoFile(null);
      setStatus("Photo uploaded");
    } catch (err) {
      setError(err.message);
      setStatus("");
    } finally {
      setPhotoUploading(false);
    }
  }

  async function handleLogout() {
    setError("");
    setStatus("Signing out...");

    try {
      await logout();
      setProfileResult(null);
      setIsEditing(false);
      setEditDraft({});
      setPhotoFile(null);
      setView("login");
      setStatus("");
    } catch (err) {
      setError(err.message);
      setStatus("");
    }
  }

  function startEdit() {
    if (!profileResult) return;
    setEditDraft(buildEditDraft(profileResult));
    setIsEditing(true);
  }

  return (
    <>
      <PageHero
        eyebrow="Profile"
        title="Onboarding and role-based profile workspace"
        summary="Create or log into an account, then view and edit your role-specific profile details."
      />

      {status ? <section className="planner-banner">{status}</section> : null}
      {error ? <section className="planner-banner planner-banner-error">{error}</section> : null}

      {view !== "profile" ? (
        <section className="planner-panel profile-auth-shell">
          <div className="profile-auth-switch" role="tablist" aria-label="Profile auth mode">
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
              onClick={openSignUp}
            >
              Sign Up
            </button>
          </div>

          {view === "signup" ? (
            <form onSubmit={handleSignUp} className="applications-upload-form profile-form-surface">
              <div className="applications-upload-form-row profile-form-grid-tight">
                <label>
                  Role
                  <select
                    value={role}
                    onChange={(e) => {
                      setRole(e.target.value);
                      resetSignupForms();
                    }}
                  >
                    <option value="student">student</option>
                    <option value="recruiter">recruiter</option>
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

              <div className="applications-upload-form-row profile-form-grid-tight">
                {role === "student" ? (
                  <StudentForm
                    form={studentForm}
                    onChange={handleOnboardingChange}
                    onToggleDegree={(degree) => handleStudentDegreeToggle("signup", degree)}
                    suffix="-signup"
                  />
                ) : (
                  <RecruiterForm form={recruiterForm} onChange={handleOnboardingChange} />
                )}
              </div>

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
                    <input type="email" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} required />
                  </label>
                ) : (
                  <label>
                    User ID
                    <input
                      type="number"
                      min="1"
                      value={loginUserId}
                      onChange={(e) => setLoginUserId(e.target.value)}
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
      ) : null}

      {view === "profile" && profileSummary ? (
        <section className="planner-panel">
          <div className="profile-photo-block">
            <div className="profile-photo-preview">
              {profileResult.photo_url ? (
                <img src={profileResult.photo_url} alt="Profile" className="profile-photo-image" />
              ) : (
                <div className="profile-photo-placeholder">No Photo</div>
              )}
            </div>
            <form onSubmit={handleUploadPhoto} className="profile-photo-form">
              <input
                type="file"
                accept="image/*"
                onChange={(event) => setPhotoFile(event.target.files?.[0] || null)}
              />
              <button type="submit" className="button button-secondary profile-action-button" disabled={!photoFile || photoUploading}>
                {photoUploading ? "Uploading..." : "Upload Photo"}
              </button>
            </form>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
            <h2 style={{ margin: 0 }}>Profile details</h2>
            {!isEditing ? (
              <button type="button" className="button" onClick={startEdit}>
                Edit
              </button>
            ) : null}
          </div>

          {!isEditing ? (
            <div className="requirements-list" style={{ marginTop: "0.75rem" }}>
              {profileSummary.map(([label, value]) => (
                <article key={label} className="requirement-row">
                  <strong>{label}</strong>
                  <span>{String(value ?? "")}</span>
                </article>
              ))}
            </div>
          ) : (
            <form onSubmit={handleSaveEdit} className="applications-upload-form" style={{ marginTop: "0.75rem" }}>
              <div className="applications-upload-form-row profile-form-grid-tight">
                <label>
                  Full name
                  <input name="full_name" value={editDraft.full_name || ""} onChange={handleEditChange} />
                </label>

                <label>
                  Email
                  <input name="email" type="email" value={editDraft.email || ""} onChange={handleEditChange} />
                </label>
              </div>

              <div className="applications-upload-form-row profile-form-grid-tight">
                {profileResult.role === "student" ? (
                  <StudentForm
                    form={editDraft}
                    onChange={handleEditChange}
                    onToggleDegree={(degree) => handleStudentDegreeToggle("edit", degree)}
                    suffix="-edit"
                  />
                ) : (
                  <RecruiterForm form={editDraft} onChange={handleEditChange} />
                )}
              </div>

              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button type="submit" className="button profile-action-button">
                  Save
                </button>
                <button
                  type="button"
                  className="button button-secondary profile-action-button"
                  onClick={() => {
                    setIsEditing(false);
                    setEditDraft({});
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div style={{ marginTop: "1rem", paddingTop: "0.75rem", borderTop: "1px solid var(--border)" }}>
            <button type="button" className="button button-secondary profile-action-button" onClick={handleLogout}>
              Log Out
            </button>
          </div>
        </section>
      ) : null}
    </>
  );
}

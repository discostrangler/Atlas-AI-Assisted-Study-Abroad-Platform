import { useEffect, useMemo, useState } from "react";
import PageHero from "../components/PageHero";
import { RecruiterForm, StudentForm } from "../components/ProfileForms";
import { updateProfile, uploadProfilePhoto } from "../api/profileApi";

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

  if (profile.role === "recruiter") {
    return {
      ...base,
      university_name: profile.profile?.university_name || "",
      job_title: profile.profile?.job_title || "",
      department: profile.profile?.department || "",
      work_email: profile.profile?.work_email || "",
    };
  }

  return base;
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
  } else if (profile.role === "recruiter") {
    payload.university_name = draft.university_name;
    payload.job_title = draft.job_title;
    payload.department = draft.department;
    payload.work_email = draft.work_email;
  }

  return payload;
}

export default function ProfilePage({ profile, onProfileChange, onLogout }) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [photoFile, setPhotoFile] = useState(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(() => buildEditDraft(profile));

  useEffect(() => {
    setIsEditing(false);
    setEditDraft(buildEditDraft(profile));
    setPhotoFile(null);
  }, [profile]);

  const profileSummary = useMemo(() => {
    if (!profile) return null;

    const rows = [
      ["User ID", profile.id],
      ["Email", profile.email],
      ["Full name", profile.full_name],
      ["Role", profile.role],
    ];

    if (profile.role === "student") {
      rows.push(["Citizenship", profile.profile?.citizenship || ""]);
      rows.push(["Current education", profile.profile?.current_education || ""]);
      rows.push(["Target country", profile.profile?.target_country || ""]);
      rows.push(["Target degrees", (profile.profile?.target_degrees || []).join(" ")]);
    } else if (profile.role === "recruiter") {
      rows.push(["University", profile.profile?.university_name || ""]);
      rows.push(["Job title", profile.profile?.job_title || ""]);
      rows.push(["Department", profile.profile?.department || ""]);
      rows.push(["Work email", profile.profile?.work_email || ""]);
    }

    return rows;
  }, [profile]);

  function handleEditChange(event) {
    const { name, value } = event.target;
    setEditDraft((prev) => ({ ...prev, [name]: value }));
  }

  function handleStudentDegreeToggle(degree) {
    setEditDraft((prev) => {
      const current = prev.target_degrees || [];
      const next = current.includes(degree) ? current.filter((item) => item !== degree) : [...current, degree];
      return { ...prev, target_degrees: next };
    });
  }

  async function handleSaveEdit(event) {
    event.preventDefault();
    if (!profile) return;

    setError("");
    setStatus("Saving profile changes...");

    try {
      const updated = await updateProfile(profile.id, buildPatchPayload(profile, editDraft));
      onProfileChange(updated);
      setStatus(`Profile #${updated.id} updated`);
    } catch (err) {
      setError(err.message);
      setStatus("");
    }
  }

  async function handleUploadPhoto(event) {
    event.preventDefault();
    if (!profile || !photoFile) return;

    setError("");
    setPhotoUploading(true);
    setStatus("Uploading photo...");

    try {
      const result = await uploadProfilePhoto(profile.id, photoFile);
      onProfileChange({ ...profile, photo_url: result.photo_url });
      setPhotoFile(null);
      setStatus("Photo uploaded");
    } catch (err) {
      setError(err.message);
      setStatus("");
    } finally {
      setPhotoUploading(false);
    }
  }

  if (!profile || !profileSummary) {
    return null;
  }

  return (
    <>
      <PageHero
        eyebrow="Profile"
        title="Manage your signed-in account"
        summary="This page now focuses on profile management only. Authentication lives at the app entry, before any workspace navigation is shown."
      />

      {status ? <section className="planner-banner">{status}</section> : null}
      {error ? <section className="planner-banner planner-banner-error">{error}</section> : null}

      <section className="planner-panel">
        <div className="profile-photo-block">
          <div className="profile-photo-preview">
            {profile.photo_url ? (
              <img src={profile.photo_url} alt="Profile" className="profile-photo-image" />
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

        <div className="profile-header-row">
          <h2>Profile details</h2>
          {!isEditing ? (
            <button type="button" className="button" onClick={() => setIsEditing(true)}>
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

            {profile.role === "student" ? (
              <div className="applications-upload-form-row profile-form-grid-tight">
                <StudentForm
                  form={editDraft}
                  onChange={handleEditChange}
                  onToggleDegree={handleStudentDegreeToggle}
                  suffix="-edit"
                />
              </div>
            ) : null}

            {profile.role === "recruiter" ? (
              <div className="applications-upload-form-row profile-form-grid-tight">
                <RecruiterForm form={editDraft} onChange={handleEditChange} />
              </div>
            ) : null}

            <div className="profile-actions-row">
              <button type="submit" className="button profile-action-button">
                Save
              </button>
              <button
                type="button"
                className="button button-secondary profile-action-button"
                onClick={() => {
                  setIsEditing(false);
                  setEditDraft(buildEditDraft(profile));
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="profile-footer-row">
          <button type="button" className="button button-secondary profile-action-button" onClick={onLogout}>
            Log Out
          </button>
        </div>
      </section>
    </>
  );
}

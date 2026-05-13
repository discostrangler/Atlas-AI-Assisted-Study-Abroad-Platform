import { useEffect, useMemo, useState } from "react";
import PageHero from "../components/PageHero";
import { createProgram, deactivateProgram, deleteProgramHard, getPrograms, updateProgram } from "../api/trackingApi";

const DEGREE_LEVELS = ["Bachelor's", "Master's", "Doctorate (PhD)", "Postdoctoral", "Other"];
const INTAKE_SEASONS = ["Fall", "Winter", "Spring", "Summer"];
const ENGLISH_REQUIREMENTS = ["IELTS 6.5", "IELTS 7.0", "TOEFL 90", "TOEFL 100", "Duolingo 120", "Duolingo 125", "Waiver possible"];

function emptyProgramForm() {
  const nowYear = new Date().getFullYear() + 1;
  return {
    name: "",
    university: "",
    country: "",
    city: "",
    major: "",
    degree_level: "Master's",
    tuition: 0,
    living_cost: 0,
    duration_years: 1,
    duration_months: 0,
    intake_season: "Fall",
    intake_year: nowYear,
    deadline: "",
    ranking_band: "",
    scholarship: false,
    internship: false,
    min_gpa: 0,
    english_requirement: "IELTS 6.5",
    eligible: true,
    is_active: true,
  };
}

function buildDraft(program) {
  return {
    name: program.name || "",
    university: program.university || "",
    country: program.country || "",
    city: program.city || "",
    major: program.major || "",
    degree_level: program.degree_level || "Master's",
    tuition: Number(program.tuition || 0),
    living_cost: Number(program.living_cost || 0),
    duration_years: Number(program.duration_years || 0),
    duration_months: Number(program.duration_months || 0),
    intake_season: program.intake_season || "Fall",
    intake_year: Number(program.intake_year || new Date().getFullYear() + 1),
    deadline: program.deadline || "",
    ranking_band: program.ranking_band || "",
    scholarship: Boolean(program.scholarship),
    internship: Boolean(program.internship),
    min_gpa: Number(program.min_gpa || 0),
    english_requirement: program.english_requirement || "IELTS 6.5",
    eligible: Boolean(program.eligible),
    is_active: Boolean(program.is_active),
  };
}

export default function ProgramsPage({ role = "recruiter" }) {
  const [programs, setPrograms] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [expandedDetail, setExpandedDetail] = useState({});
  const [editing, setEditing] = useState({});
  const [createExpanded, setCreateExpanded] = useState(false);
  const [createForm, setCreateForm] = useState(emptyProgramForm());
  const [filters, setFilters] = useState({ query: "", country: "All", major: "All", status: "All" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadPrograms({ silent = false } = {}) {
    if (!silent) {
      setLoading(true);
    }
    setError("");
    try {
      const data = await getPrograms();
      const rows = data.programs || [];
      setPrograms(rows);
      setDrafts(Object.fromEntries(rows.map((program) => [program.id, buildDraft(program)])));
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadPrograms();
  }, []);

  const countries = useMemo(
    () => ["All", ...new Set(programs.map((program) => program.country).filter(Boolean))],
    [programs],
  );
  const majors = useMemo(
    () => ["All", ...new Set(programs.map((program) => program.major).filter(Boolean))],
    [programs],
  );

  const filteredPrograms = useMemo(() => {
    const query = filters.query.trim().toLowerCase();
    return programs.filter((program) => {
      if (query && !`${program.name} ${program.university}`.toLowerCase().includes(query)) return false;
      if (filters.country !== "All" && program.country !== filters.country) return false;
      if (filters.major !== "All" && program.major !== filters.major) return false;
      if (filters.status === "active" && !program.is_active) return false;
      if (filters.status === "inactive" && program.is_active) return false;
      return true;
    });
  }, [programs, filters]);

  function setDraft(programId, key, value) {
    setDrafts((prev) => ({ ...prev, [programId]: { ...(prev[programId] || {}), [key]: value } }));
  }

  async function handleCreate(event) {
    event.preventDefault();
    setError("");
    try {
      const created = await createProgram(createForm);
      const program = created?.program || created;
      if (program && program.id != null) {
        setPrograms((prev) => [...prev, program]);
        setDrafts((prev) => ({ ...prev, [program.id]: buildDraft(program) }));
      } else {
        await loadPrograms({ silent: true });
      }
      setCreateForm(emptyProgramForm());
      setCreateExpanded(false);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSave(programId) {
    setError("");
    const snapshot = programs;
    const draft = drafts[programId] || {};
    setPrograms((prev) => prev.map((p) => (p.id === programId ? { ...p, ...draft } : p)));
    setEditing((prev) => ({ ...prev, [programId]: false }));
    try {
      const updated = await updateProgram(programId, draft);
      const program = updated?.program || updated;
      if (program && program.id != null) {
        setPrograms((prev) => prev.map((p) => (p.id === programId ? program : p)));
        setDrafts((prev) => ({ ...prev, [programId]: buildDraft(program) }));
      }
    } catch (err) {
      setPrograms(snapshot);
      setError(err.message);
    }
  }

  async function handleDeactivate(programId) {
    setError("");
    const snapshot = programs;
    setPrograms((prev) => prev.map((p) => (p.id === programId ? { ...p, is_active: false } : p)));
    try {
      await deactivateProgram(programId);
    } catch (err) {
      setPrograms(snapshot);
      setError(err.message);
    }
  }

  async function handleActivate(programId) {
    setError("");
    const snapshot = programs;
    setPrograms((prev) => prev.map((p) => (p.id === programId ? { ...p, is_active: true } : p)));
    try {
      await updateProgram(programId, { is_active: true });
    } catch (err) {
      setPrograms(snapshot);
      setError(err.message);
    }
  }

  async function handleHardDelete(programId) {
    setError("");
    const snapshot = programs;
    setPrograms((prev) => prev.filter((p) => p.id !== programId));
    try {
      await deleteProgramHard(programId);
    } catch (err) {
      setPrograms(snapshot);
      setError(err.message);
    }
  }

  return (
    <>
      <PageHero
        eyebrow="Programs"
        title={role === "admin" ? "Program Catalog (Admin)" : "Program Catalog (Recruiter)"}
        summary="Filter programs on the left, inspect concise list on the right, and open details when needed."
      />

      {error ? (
        <section className="status-slot">
          <section className="planner-banner planner-banner-error">{error}</section>
        </section>
      ) : null}

      {createExpanded ? (
        <section className="planner-panel">
          <button type="button" className="button program-create-toggle" onClick={() => setCreateExpanded((v) => !v)}>
            Hide Program Form
          </button>
          <form onSubmit={handleCreate} className="applications-upload-form" style={{ marginTop: "0.75rem" }}>
            <div className="applications-upload-form-row profile-form-grid-tight">
              <label>Program Name<input required value={createForm.name} onChange={(e) => setCreateForm((p) => ({ ...p, name: e.target.value }))} /></label>
              <label>University<input required value={createForm.university} onChange={(e) => setCreateForm((p) => ({ ...p, university: e.target.value }))} /></label>
              <label>Country<input value={createForm.country} onChange={(e) => setCreateForm((p) => ({ ...p, country: e.target.value }))} /></label>
              <label>City<input value={createForm.city} onChange={(e) => setCreateForm((p) => ({ ...p, city: e.target.value }))} /></label>
              <label>Major<input value={createForm.major} onChange={(e) => setCreateForm((p) => ({ ...p, major: e.target.value }))} /></label>
              <label>Degree Level
                <select value={createForm.degree_level} onChange={(e) => setCreateForm((p) => ({ ...p, degree_level: e.target.value }))}>
                  {DEGREE_LEVELS.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label>Duration Year<input type="number" min="0" max="20" value={createForm.duration_years} onChange={(e) => setCreateForm((p) => ({ ...p, duration_years: Number(e.target.value || 0) }))} /></label>
              <label>Duration Month<input type="number" min="0" max="11" value={createForm.duration_months} onChange={(e) => setCreateForm((p) => ({ ...p, duration_months: Number(e.target.value || 0) }))} /></label>
              <label>Intake Season
                <select value={createForm.intake_season} onChange={(e) => setCreateForm((p) => ({ ...p, intake_season: e.target.value }))}>
                  {INTAKE_SEASONS.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label>Intake Year<input type="number" min="2000" max="2100" value={createForm.intake_year} onChange={(e) => setCreateForm((p) => ({ ...p, intake_year: Number(e.target.value || 0) }))} /></label>
              <label>Deadline<input type="date" value={createForm.deadline} onChange={(e) => setCreateForm((p) => ({ ...p, deadline: e.target.value }))} /></label>
              <label>English Requirement
                <select value={createForm.english_requirement} onChange={(e) => setCreateForm((p) => ({ ...p, english_requirement: e.target.value }))}>
                  {ENGLISH_REQUIREMENTS.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label>Tuition<input type="number" min="0" value={createForm.tuition} onChange={(e) => setCreateForm((p) => ({ ...p, tuition: Number(e.target.value || 0) }))} /></label>
              <label>Living Cost<input type="number" min="0" value={createForm.living_cost} onChange={(e) => setCreateForm((p) => ({ ...p, living_cost: Number(e.target.value || 0) }))} /></label>
              <label>Ranking Band<input value={createForm.ranking_band} onChange={(e) => setCreateForm((p) => ({ ...p, ranking_band: e.target.value }))} /></label>
              <label>Min GPA<input type="number" min="0" max="10" step="0.01" value={createForm.min_gpa} onChange={(e) => setCreateForm((p) => ({ ...p, min_gpa: Number(e.target.value || 0) }))} /></label>
            </div>
            <fieldset className="program-features-fieldset">
              <legend>Program features</legend>
              <label><input type="checkbox" checked={createForm.scholarship} onChange={(e) => setCreateForm((p) => ({ ...p, scholarship: e.target.checked }))} /> Offers scholarship</label>
              <label><input type="checkbox" checked={createForm.internship} onChange={(e) => setCreateForm((p) => ({ ...p, internship: e.target.checked }))} /> Includes internship</label>
              <label><input type="checkbox" checked={createForm.eligible} onChange={(e) => setCreateForm((p) => ({ ...p, eligible: e.target.checked }))} /> Currently accepting applications</label>
            </fieldset>
            <div className="profile-actions-row">
              <button type="submit" className="button">Create</button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="program-shell">
        <aside className="filter-panel">
          {!createExpanded ? (
            <button
              type="button"
              className="button program-create-toggle program-create-toggle--filter"
              onClick={() => setCreateExpanded(true)}
            >
              Create New Program
            </button>
          ) : null}
          <div className="section-heading-inline"><h2>Filters</h2></div>
          <label className="field-block">
            <span>Search</span>
            <input className="text-input" value={filters.query} onChange={(e) => setFilters((p) => ({ ...p, query: e.target.value }))} placeholder="Program or university" />
          </label>
          <label className="field-block">
            <span>Country</span>
            <div className="select-shell">
              <select className="select-input" value={filters.country} onChange={(e) => setFilters((p) => ({ ...p, country: e.target.value }))}>
                {countries.map((country) => <option key={country} value={country}>{country}</option>)}
              </select>
            </div>
          </label>
          <label className="field-block">
            <span>Major</span>
            <div className="select-shell">
              <select className="select-input" value={filters.major} onChange={(e) => setFilters((p) => ({ ...p, major: e.target.value }))}>
                {majors.map((major) => <option key={major} value={major}>{major}</option>)}
              </select>
            </div>
          </label>
          <label className="field-block">
            <span>Status</span>
            <div className="select-shell">
              <select className="select-input" value={filters.status} onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}>
                <option value="All">All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </label>
        </aside>

        <div className="program-results">
          <section className="results-toolbar">
            <div>
              <p className="list-label">Program list</p>
              <h2>{filteredPrograms.length} programs</h2>
            </div>
          </section>
          <section className="program-list">
            {loading && programs.length === 0 ? <p>Loading...</p> : null}
            {!loading && filteredPrograms.length === 0 ? <p>No matching programs.</p> : null}
            {filteredPrograms.map((program) => {
              const isExpanded = Boolean(expandedDetail[program.id]);
              const isEditing = Boolean(editing[program.id]);
              const draft = drafts[program.id] || buildDraft(program);
              return (
                <article key={program.id} className="program-card">
                  <div className="program-card-header">
                    <div>
                      <h2 style={{ marginBottom: "0.2rem" }}>{program.name}</h2>
                      <p className="program-university">{program.university}</p>
                    </div>
                    <div className="program-card-header-right">
                      <span className={program.is_active ? "state-pill state-pill-active" : "state-pill state-pill-inactive"}>
                        {program.is_active ? "Active" : "Inactive"}
                      </span>
                      <button
                        type="button"
                        className={`program-expand-toggle${isExpanded ? " is-open" : ""}`}
                        aria-expanded={isExpanded}
                        aria-label={isExpanded ? "Hide program details" : "Show program details"}
                        onClick={() => setExpandedDetail((p) => ({ ...p, [program.id]: !isExpanded }))}
                      >
                        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                          <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    </div>
                  </div>
                  {isExpanded ? (
                    <div className="admin-detail-panel">
                      {!isEditing ? (
                        <>
                          <div className="admin-detail-grid">
                            <div>{program.country}, {program.city}</div>
                            <div>{program.major} · {program.degree_level}</div>
                            <div>Duration: {program.duration_years}Y {program.duration_months}M</div>
                            <div>Intake: {program.intake_season} {program.intake_year}</div>
                            <div>Deadline: {program.deadline || "N/A"}</div>
                            <div>English: {program.english_requirement || "N/A"}</div>
                          </div>
                          <div className="profile-actions-row">
                            <button type="button" className="button" onClick={() => setEditing((p) => ({ ...p, [program.id]: true }))}>Edit</button>
                            {program.is_active ? (
                              <button type="button" className="button button-secondary" onClick={() => handleDeactivate(program.id)}>Deactivate</button>
                            ) : (
                              <button type="button" className="button button-secondary" onClick={() => handleActivate(program.id)}>Activate</button>
                            )}
                            <button type="button" className="button button-secondary" onClick={() => handleHardDelete(program.id)}>Hard Delete</button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="applications-upload-form-row profile-form-grid-tight">
                            <label>Program<input value={draft.name} onChange={(e) => setDraft(program.id, "name", e.target.value)} /></label>
                            <label>University<input value={draft.university} onChange={(e) => setDraft(program.id, "university", e.target.value)} /></label>
                            <label>Country<input value={draft.country} onChange={(e) => setDraft(program.id, "country", e.target.value)} /></label>
                            <label>City<input value={draft.city} onChange={(e) => setDraft(program.id, "city", e.target.value)} /></label>
                            <label>Major<input value={draft.major} onChange={(e) => setDraft(program.id, "major", e.target.value)} /></label>
                            <label>Degree
                              <select value={draft.degree_level} onChange={(e) => setDraft(program.id, "degree_level", e.target.value)}>
                                {DEGREE_LEVELS.map((item) => <option key={item} value={item}>{item}</option>)}
                              </select>
                            </label>
                            <label>Tuition<input type="number" min="0" value={draft.tuition} onChange={(e) => setDraft(program.id, "tuition", Number(e.target.value || 0))} /></label>
                            <label>Living Cost<input type="number" min="0" value={draft.living_cost} onChange={(e) => setDraft(program.id, "living_cost", Number(e.target.value || 0))} /></label>
                            <label>Duration Year<input type="number" min="0" max="20" value={draft.duration_years} onChange={(e) => setDraft(program.id, "duration_years", Number(e.target.value || 0))} /></label>
                            <label>Duration Month<input type="number" min="0" max="11" value={draft.duration_months} onChange={(e) => setDraft(program.id, "duration_months", Number(e.target.value || 0))} /></label>
                            <label>Intake Season
                              <select value={draft.intake_season} onChange={(e) => setDraft(program.id, "intake_season", e.target.value)}>
                                {INTAKE_SEASONS.map((item) => <option key={item} value={item}>{item}</option>)}
                              </select>
                            </label>
                            <label>Intake Year<input type="number" min="2000" max="2100" value={draft.intake_year} onChange={(e) => setDraft(program.id, "intake_year", Number(e.target.value || 0))} /></label>
                            <label>Deadline<input type="date" value={draft.deadline || ""} onChange={(e) => setDraft(program.id, "deadline", e.target.value)} /></label>
                            <label>Ranking Band<input value={draft.ranking_band} onChange={(e) => setDraft(program.id, "ranking_band", e.target.value)} /></label>
                            <label>Min GPA<input type="number" min="0" max="10" step="0.01" value={draft.min_gpa} onChange={(e) => setDraft(program.id, "min_gpa", Number(e.target.value || 0))} /></label>
                            <label>English
                              <select value={draft.english_requirement} onChange={(e) => setDraft(program.id, "english_requirement", e.target.value)}>
                                {ENGLISH_REQUIREMENTS.map((item) => <option key={item} value={item}>{item}</option>)}
                              </select>
                            </label>
                          </div>
                          <fieldset className="program-features-fieldset">
                            <legend>Program features</legend>
                            <label><input type="checkbox" checked={Boolean(draft.scholarship)} onChange={(e) => setDraft(program.id, "scholarship", e.target.checked)} /> Offers scholarship</label>
                            <label><input type="checkbox" checked={Boolean(draft.internship)} onChange={(e) => setDraft(program.id, "internship", e.target.checked)} /> Includes internship</label>
                            <label><input type="checkbox" checked={Boolean(draft.eligible)} onChange={(e) => setDraft(program.id, "eligible", e.target.checked)} /> Currently accepting applications</label>
                          </fieldset>
                          <div className="profile-actions-row">
                            <button type="button" className="button" onClick={() => handleSave(program.id)}>Save</button>
                            <button type="button" className="button button-secondary" onClick={() => setEditing((p) => ({ ...p, [program.id]: false }))}>Cancel</button>
                          </div>
                        </>
                      )}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </section>
        </div>
      </section>
    </>
  );
}

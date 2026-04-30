import { COUNTRIES } from "../data/countries";

export const CURRENT_EDUCATION_OPTIONS = [
  "Primary School",
  "Middle School",
  "High School",
  "Bachelor",
  "Master",
  "PhD",
  "Postdoctoral",
  "Other",
];

export const TARGET_DEGREE_OPTIONS = ["Bachelor's", "Master's", "Doctorate (PhD)", "Postdoctoral", "Other"];

export function createStudentFormState() {
  return {
    email: "",
    full_name: "",
    password: "",
    password_confirm: "",
    citizenship: "",
    current_education: "",
    target_country: "",
    target_degrees: "",
  };
}

export function createRecruiterFormState() {
  return {
    email: "",
    full_name: "",
    password: "",
    password_confirm: "",
    university_name: "",
    job_title: "",
    department: "",
    work_email: "",
  };
}

export const PASSWORD_MIN_LENGTH = 8;

/**
 * Inputs for a new password + a confirmation. Used on all three sign-up
 * flows (student / recruiter / admin). The parent owns the form state and
 * wires `name="password"` / `name="password_confirm"` into its reducer.
 */
export function PasswordFields({ form, onChange, suffix = "" }) {
  return (
    <>
      <label>
        Password
        <input
          id={`password${suffix}`}
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          value={form.password || ""}
          onChange={onChange}
          required
        />
      </label>
      <label>
        Confirm password
        <input
          id={`password-confirm${suffix}`}
          name="password_confirm"
          type="password"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          value={form.password_confirm || ""}
          onChange={onChange}
          required
        />
      </label>
    </>
  );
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

export function StudentForm({ form, onChange, onToggleDegree, suffix = "" }) {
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

export function RecruiterForm({ form, onChange }) {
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

import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import RecruiterApplicationDetailsSection from "../components/RecruiterApplicationDetailsSection";

const TABS = [
  { id: "program-info", label: "Program Info" },
  { id: "requirements", label: "Requirements" },
  { id: "documents", label: "Documents" },
  { id: "questions", label: "Questions" },
  { id: "review", label: "Review settings" },
];

function ReqBadge({ children, variant = "required" }) {
  return (
    <span className={`rps-badge rps-badge--${variant}`} title={variant === "required" ? "Required" : "Optional"}>
      {children}
    </span>
  );
}

function LabelWithReq({ children, required }) {
  return (
    <span className="rps-label-inline">
      <span>{children}</span>
      {required ? <ReqBadge>Required</ReqBadge> : <ReqBadge variant="optional">Optional</ReqBadge>}
    </span>
  );
}

function RubricBar({ label, pct }) {
  return (
    <div className="rps-rubric-row">
      <span className="rps-rubric-label">{label}</span>
      <div className="rps-rubric-track" role="presentation">
        <div className="rps-rubric-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="rps-rubric-pct">{pct}%</span>
    </div>
  );
}

export default function RecruiterProgramSettingsPage({ currentUser }) {
  const [activeTab, setActiveTab] = useState("program-info");
  const refProgramInfo = useRef(null);
  const refRequirements = useRef(null);
  const refDocuments = useRef(null);
  const refQuestions = useRef(null);
  const refReview = useRef(null);

  const scrollMap = {
    "program-info": refProgramInfo,
    requirements: refRequirements,
    documents: refDocuments,
    questions: refQuestions,
    review: refReview,
  };

  function scrollToSection(id) {
    setActiveTab(id);
    scrollMap[id]?.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const dept = currentUser?.profile?.department || "EECS Department";
  const school = currentUser?.profile?.university_name || "School of Engineering";

  return (
    <div className="rps-page">
      <nav className="rps-breadcrumb" aria-label="Breadcrumb">
        <Link to="/listings">My listings</Link>
        <span className="rps-breadcrumb-sep">›</span>
        <span>Listing editor</span>
      </nav>

      <header className="rps-header">
        <div className="rps-header-main">
          <h1 className="rps-title">Ph.D. Program — Computer Science</h1>
          <p className="rps-subtitle">
            {school} · {dept}
          </p>
          <span className="rps-status-pill">Live — accepting applications</span>
        </div>
      </header>

      <div className="rps-tabs" role="tablist" aria-label="Program settings sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            className={`rps-tab ${activeTab === t.id ? "rps-tab--active" : ""}`}
            onClick={() => scrollToSection(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="rps-grid">
        <div className="rps-main">
          <section ref={refProgramInfo} className="rps-section rps-panel" id="rps-program-info">
            <h2 className="rps-section-title">Program overview</h2>
            <div className="rps-field-grid">
              <label className="rps-field">
                Program title
                <input className="rps-input" readOnly defaultValue="Ph.D. in Computer Science" />
              </label>
              <label className="rps-field">
                Degree level
                <input className="rps-input" readOnly defaultValue="Ph.D." />
              </label>
              <label className="rps-field">
                Entry term
                <input className="rps-input" readOnly defaultValue="Fall 2026" />
              </label>
            </div>
            <label className="rps-field rps-field--block">
              Program description
              <textarea
                className="rps-textarea"
                readOnly
                rows={5}
                defaultValue="Doctoral training emphasizing rigorous foundations and research leadership. Students join faculty-led groups across AI/ML, systems, theory, and interdisciplinary areas. Funding typically includes RA/TA support subject to satisfactory progress."
              />
            </label>
            <label className="rps-field rps-field--block">
              Research areas / focus (tags)
              <input
                className="rps-input"
                readOnly
                defaultValue="Artificial Intelligence, Machine Learning, NLP, Systems, Computer Vision, Theory"
              />
            </label>
            <label className="rps-field rps-field--block">
              Program website URL
              <input className="rps-input" readOnly type="url" defaultValue="https://www.example.edu/cs/phd" />
            </label>
          </section>

          <div ref={refRequirements} className="rps-requirements-wrap">
            <section className="rps-section rps-panel" id="rps-requirements">
              <h2 className="rps-section-title">Eligibility requirements</h2>
              <p className="rps-help">
                Aligned with common Stanford- and Harvard GSAS-style wording: prior degree, field background, quantitative expectations, and English proficiency.
              </p>
              <div className="rps-field-grid">
                <label className="rps-field">
                  Prior degree required
                  <input className="rps-input" readOnly defaultValue="Bachelor's or Master's" />
                </label>
                <label className="rps-field">
                  Acceptable majors / fields
                  <input className="rps-input" readOnly defaultValue="CS, EE, Mathematics, Statistics, or closely related" />
                </label>
              </div>
              <div className="rps-field-grid rps-field-grid--3">
                <label className="rps-field">
                  Minimum GPA (4.0 scale)
                  <input className="rps-input" readOnly defaultValue="3.5" />
                </label>
                <label className="rps-field">
                  GRE General
                  <input className="rps-input" readOnly defaultValue="Optional — department does not require for 2026" />
                </label>
                <label className="rps-field">
                  GRE Subject
                  <input className="rps-input" readOnly defaultValue="Not required" />
                </label>
              </div>
              <div className="rps-field-grid">
                <label className="rps-field">
                  TOEFL iBT minimum
                  <input className="rps-input" readOnly defaultValue="100" />
                </label>
                <label className="rps-field">
                  IELTS Academic minimum
                  <input className="rps-input" readOnly defaultValue="7.5" />
                </label>
              </div>
              <label className="rps-field rps-field--block">
                English proficiency exemption
                <textarea
                  className="rps-textarea"
                  readOnly
                  rows={2}
                  defaultValue="Exemption may apply for applicants who have completed a full-time bachelor’s or higher degree at a U.S. institution or in certain English-medium programs; see graduate admissions policy."
                />
              </label>
            </section>

            <section className="rps-section rps-panel" id="rps-deadlines">
              <h2 className="rps-section-title">Application deadlines</h2>
              <ul className="rps-deadline-list">
                <li>
                  <strong>Round 1 — Early consideration:</strong> December 1, 2025
                </li>
                <li>
                  <strong>Round 2 — Regular decision:</strong> January 15, 2026
                </li>
                <li className="rps-deadline-final">
                  <strong>Final / hard deadline:</strong> March 1, 2026
                </li>
              </ul>
            </section>
          </div>

          <section ref={refDocuments} className="rps-section rps-panel" id="rps-documents">
            <h2 className="rps-section-title">Required documents</h2>
            <p className="rps-help">
              Transcript and letter policies follow practices published by Stanford and Harvard GSAS: <strong>unofficial</strong> transcripts only at
              application; official transcripts after admission. Letters are submitted only by recommenders in the portal.
            </p>

            <ul className="rps-doc-list">
              <li className="rps-doc-item">
                <div className="rps-doc-head">
                  <LabelWithReq required>Statement of purpose</LabelWithReq>
                </div>
                <p className="rps-doc-note">Typically 1–2 pages; research fit and faculty alignment.</p>
              </li>
              <li className="rps-doc-item">
                <div className="rps-doc-head">
                  <LabelWithReq required>CV / résumé</LabelWithReq>
                </div>
              </li>
              <li className="rps-doc-item">
                <div className="rps-doc-head">
                  <LabelWithReq required>Unofficial transcripts</LabelWithReq>
                </div>
                <p className="rps-doc-note rps-doc-note--emphasis">
                  Upload <strong>unofficial</strong> transcripts for all post-secondary institutions with your application.{" "}
                  <strong>Official</strong> transcripts are required only <em>after</em> an offer of admission; do not mail official transcripts during initial
                  review. (Harvard GSAS and Stanford graduate admissions publish this split clearly.)
                </p>
              </li>
              <li className="rps-doc-item">
                <div className="rps-doc-head">
                  <LabelWithReq required>Letters of recommendation</LabelWithReq>
                  <span className="rps-doc-meta">Exactly 3</span>
                </div>
                <p className="rps-doc-note rps-doc-note--emphasis">
                  Three (3) letters are required. Recommenders must submit letters <strong>directly through the application portal</strong>; applicants may not
                  upload or forward letters on behalf of recommenders.
                </p>
              </li>
              <li className="rps-doc-item">
                <div className="rps-doc-head">
                  <LabelWithReq required={false}>Writing sample</LabelWithReq>
                </div>
                <p className="rps-doc-note">Optional unless applying to a track that specifies one.</p>
              </li>
              <li className="rps-doc-item">
                <div className="rps-doc-head">
                  <span className="rps-label-inline">
                    <span>Diversity statement — Enriching the learning community</span>
                    <ReqBadge variant="optional">Optional</ReqBadge>
                  </span>
                </div>
                <p className="rps-doc-note">
                  Optional essay used at Stanford and peer institutions to describe lived experience and contributions to an inclusive community.
                </p>
              </li>
            </ul>
          </section>

          <section ref={refQuestions} className="rps-section rps-panel" id="rps-questions">
            <h2 className="rps-section-title">Program-specific questions</h2>
            <p className="rps-help">Experience and policy questions similar to Stanford’s application structure (research experience, faculty interest, integrity).</p>

            <ul className="rps-q-list">
              <li className="rps-q-item">
                <div className="rps-q-head">
                  <LabelWithReq required>Research experience</LabelWithReq>
                  <span className="rps-q-type">Long answer</span>
                </div>
                <p className="rps-q-note">Describe prior research, your role, and outcomes (publications where applicable).</p>
              </li>
              <li className="rps-q-item">
                <div className="rps-q-head">
                  <LabelWithReq required>Faculty interest</LabelWithReq>
                  <span className="rps-q-type">List up to 3 faculty</span>
                </div>
              </li>
              <li className="rps-q-item">
                <div className="rps-q-head">
                  <LabelWithReq required={false}>Faculty contact</LabelWithReq>
                  <span className="rps-q-type">Yes / No + optional text</span>
                </div>
              </li>
              <li className="rps-q-item">
                <div className="rps-q-head">
                  <LabelWithReq required={false}>Publications, presentations, and posters</LabelWithReq>
                  <span className="rps-q-type">Text + optional PDF</span>
                </div>
                <p className="rps-q-note">
                  Mirrors Stanford’s experience section: list peer-reviewed papers, talks, workshop posters, and preprints relevant to your profile.
                </p>
              </li>
              <li className="rps-q-item">
                <div className="rps-q-head">
                  <LabelWithReq required={false}>External fellowships</LabelWithReq>
                  <span className="rps-q-type">Checkboxes + short text</span>
                </div>
                <p className="rps-q-note">
                  Indicate if you are applying to <strong>Knight-Hennessy Scholars</strong>, <strong>NSF GRFP</strong>, or other named programs; brief context if
                  applicable.
                </p>
              </li>
              <li className="rps-q-item">
                <div className="rps-q-head">
                  <LabelWithReq required>Academic integrity disclosure</LabelWithReq>
                  <span className="rps-q-type">Required attestation</span>
                </div>
                <p className="rps-q-note rps-doc-note--emphasis">
                  Applicants must disclose prior academic probation, suspension, or related disciplinary action. This is a standard required integrity question on
                  Stanford’s graduate application.
                </p>
              </li>
            </ul>
          </section>

          <section ref={refReview} className="rps-section rps-panel" id="rps-review">
            <h2 className="rps-section-title">Evaluation rubric (committee weighting)</h2>
            <p className="rps-help">Illustrative weights for faculty review — adjust to your governance process.</p>
            <div className="rps-rubric">
              <RubricBar label="Research excellence & publications" pct={30} />
              <RubricBar label="Statement of purpose" pct={20} />
              <RubricBar label="Academic record (GPA + transcripts)" pct={20} />
              <RubricBar label="Letters of recommendation" pct={15} />
              <RubricBar label="Test scores (GRE / English)" pct={15} />
            </div>
          </section>

          <section className="rps-section rps-panel rps-panel--muted">
            <h2 className="rps-section-title">Supplemental postings (your uploads)</h2>
            <p className="rps-help">PDFs or notes you publish in addition to this template (e.g. internal addenda).</p>
            <RecruiterApplicationDetailsSection />
          </section>
        </div>

        <aside className="rps-sidebar">
          <div className="rps-widget">
            <h3 className="rps-widget-title">Listing summary</h3>
            <table className="rps-mini-table">
              <tbody>
                <tr>
                  <th scope="row">Application fee</th>
                  <td>$105</td>
                </tr>
                <tr>
                  <th scope="row">Fee waiver</th>
                  <td>Yes — need-based (per policy)</td>
                </tr>
                <tr>
                  <th scope="row">Funding</th>
                  <td>Full (RA/TA typical)</td>
                </tr>
                <tr>
                  <th scope="row">Stipend (illustrative)</th>
                  <td>$42,000 / yr</td>
                </tr>
                <tr>
                  <th scope="row">Visibility</th>
                  <td>Public catalog</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="rps-widget">
            <h3 className="rps-widget-title">Contacts</h3>
            <ul className="rps-contact-list">
              <li>
                <strong>Admissions office</strong>
                <br />
                <a href="mailto:grad-admissions@example.edu">grad-admissions@example.edu</a>
              </li>
              <li>
                <strong>Director of Graduate Studies</strong>
                <br />
                Prof. A. Chen
              </li>
              <li>
                <strong>Program coordinator</strong>
                <br />
                See department directory
              </li>
            </ul>
          </div>

          <div className="rps-widget">
            <h3 className="rps-widget-title">Key dates</h3>
            <ul className="rps-key-dates">
              <li>
                <span>Portal opens</span>
                <strong>Sept 1, 2025</strong>
              </li>
              <li className="rps-key-dates--alert">
                <span>Hard deadline</span>
                <strong>Mar 1, 2026</strong>
              </li>
              <li>
                <span>Decisions (typical)</span>
                <strong>Mar–Apr 2026</strong>
              </li>
              <li>
                <span>Reply deadline (US)</span>
                <strong>Apr 15, 2026</strong>
              </li>
            </ul>
          </div>

          <div className="rps-widget rps-widget--compliance">
            <h3 className="rps-widget-title">Compliance & policies</h3>
            <ul className="rps-compliance-list">
              <li>
                <a href="https://www.stanford.edu/site/nondiscrimination/" target="_blank" rel="noreferrer">
                  Nondiscrimination policy
                </a>{" "}
                — institutional statement of equal opportunity (typical Stanford-style link pattern).
              </li>
              <li>
                <strong>April 15 Resolution</strong> — U.S. graduate programs commonly follow the Council of Graduate Schools resolution: admitted applicants have
                until April 15 to accept funded offers without penalty from other CGS member institutions.
              </li>
              <li>
                <strong>One application per cycle</strong> — Applicants may submit only one application to this Ph.D. program per admission cycle (duplicate or
                concurrent applications may be withdrawn).
              </li>
              <li>
                <a href="https://www.harvard.edu/privacy-policy/" target="_blank" rel="noreferrer">
                  Privacy policy
                </a>{" "}
                — how applicant data are handled (placeholder URL pattern).
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

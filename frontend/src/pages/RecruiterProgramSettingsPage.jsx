import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import RecruiterApplicationDetailsSection from "../components/RecruiterApplicationDetailsSection";
import { fetchRecruiterImportUrl } from "../api/recruiterApi";
import { createProgram, getProgramDetail, updateProgram } from "../api/trackingApi";
import { applyTemplateToListing, listRequirementTemplates } from "../api/sprint7Api";
import { emptyListingForm } from "../data/listingFormDefaults";
import { parseListingFromFreeText } from "../utils/listingTextParse";
import { buildProgramPayload, programToForm } from "../utils/listingPayloadMapper";

function ApplyTemplatePanel({ listingId, isNew, onApplied }) {
  const [templates, setTemplates] = useState([]);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    listRequirementTemplates()
      .then((response) => setTemplates(response.templates || []))
      .catch(() => setTemplates([]));
  }, []);

  if (isNew) {
    return (
      <section className="rps-panel rps-template-panel">
        <h2 className="rps-section-title">Apply a requirement template</h2>
        <p className="rps-help">Save the listing first, then come back to apply an admin-curated template.</p>
      </section>
    );
  }

  async function apply() {
    if (!selected) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await applyTemplateToListing(Number(listingId), Number(selected));
      setMessage(`Applied ${result.template.name} v${result.template.version}.`);
      if (onApplied) onApplied(result);
    } catch (e) {
      setMessage(e.message || "Unable to apply template.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rps-panel rps-template-panel">
      <h2 className="rps-section-title">Apply a requirement template</h2>
      <p className="rps-help">
        Pin an admin template to this listing. Documents become required for every applicant; rubric criteria seed the
        review tab. Listings stay pinned to the version you applied — admin can issue a v2 without disturbing live work.
      </p>
      <div className="rps-template-row">
        <select
          className="rps-template-select"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          disabled={templates.length === 0}
        >
          <option value="">Choose a template…</option>
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {template.name} v{template.version}
            </option>
          ))}
        </select>
        <button type="button" className="button" disabled={!selected || busy} onClick={apply}>
          {busy ? "Applying…" : "Apply"}
        </button>
      </div>
      {message && <p className="rps-help" role="status">{message}</p>}
    </section>
  );
}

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

function RubricBar({ label, pct, onPctChange }) {
  return (
    <div className="rps-rubric-row">
      <span className="rps-rubric-label">{label}</span>
      <div className="rps-rubric-track" role="presentation">
        <div className="rps-rubric-fill" style={{ width: `${pct}%` }} />
      </div>
      <input
        className="rps-rubric-input"
        type="number"
        min={0}
        max={100}
        value={pct}
        onChange={(e) => onPctChange(Number(e.target.value))}
        aria-label={`${label} weight percent`}
      />
      <span className="rps-rubric-pct">{pct}%</span>
    </div>
  );
}

export default function RecruiterProgramSettingsPage({ currentUser }) {
  const { listingId } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(() => emptyListingForm());
  const [saveBusy, setSaveBusy] = useState(false);
  const [pasteBox, setPasteBox] = useState("");
  const [importUrl, setImportUrl] = useState("");
  const [importLoading, setImportLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("program-info");
  const [loadState, setLoadState] = useState("idle"); // idle | loading | ready | error
  const [loadError, setLoadError] = useState("");
  const refProgramInfo = useRef(null);
  const refRequirements = useRef(null);
  const refDocuments = useRef(null);
  const refQuestions = useRef(null);
  const refReview = useRef(null);

  const isNew = !listingId || listingId === "new";
  const dept = currentUser?.profile?.department || "EECS Department";
  const school = currentUser?.profile?.university_name || "School of Engineering";

  // Load the backing program from Supabase when editing an existing listing.
  // For new listings we start from `emptyListingForm()` — no local cache.
  useEffect(() => {
    let active = true;
    setPasteBox("");
    setImportUrl("");
    if (isNew) {
      setForm(emptyListingForm());
      setLoadState("ready");
      setLoadError("");
      return undefined;
    }
    const numericId = Number(listingId);
    if (!Number.isFinite(numericId)) {
      setLoadState("error");
      setLoadError(
        `Listing id "${listingId}" is not a backend program id. Open it from "My listings" to load the live row.`,
      );
      setForm(emptyListingForm());
      return undefined;
    }
    async function load() {
      setLoadState("loading");
      setLoadError("");
      try {
        const program = await getProgramDetail(numericId);
        if (!active) return;
        setForm(programToForm(program, emptyListingForm()));
        setLoadState("ready");
      } catch (err) {
        if (!active) return;
        setLoadError(err?.message || "Failed to load program");
        setLoadState("error");
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [listingId, isNew]);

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

  function setField(key) {
    return (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  }

  async function onFetchFromUrl() {
    const u = importUrl.trim();
    if (!u) {
      window.alert("Paste a full URL (https://…).");
      return;
    }
    setImportLoading(true);
    try {
      const data = await fetchRecruiterImportUrl(u);
      const block = [data.fetched_title ? `# ${data.fetched_title}\n` : "", data.text || ""].join("\n").trim();
      setPasteBox(block);
      window.alert("Page text loaded into the box. Review it, then click “Parse & fill fields”.");
    } catch (e) {
      window.alert(e.message || "Could not import this URL.");
    } finally {
      setImportLoading(false);
    }
  }

  function applyParsedPaste() {
    const patch = parseListingFromFreeText(pasteBox);
    const keys = Object.keys(patch);
    if (keys.length === 0) {
      window.alert(
        "No fields could be inferred. Try pasting plain text (not a screenshot) with lines like: minimum GPA, TOEFL/IELTS scores, application fee, deadlines, GRE, or a program URL.",
      );
      return;
    }
    setForm((f) => ({ ...f, ...patch }));
    window.alert(`Filled ${keys.length} field(s): ${keys.join(", ")}. Review and edit below.`);
  }

  async function saveListing() {
    if (!form.programTitle?.trim()) {
      const ok = window.confirm("Program title is empty. Save this listing anyway?");
      if (!ok) return;
    }
    setSaveBusy(true);
    try {
      const existingBackendId = !isNew && Number.isFinite(Number(listingId))
        ? Number(listingId)
        : null;

      let payload;
      try {
        payload = buildProgramPayload(form, currentUser, {
          partial: existingBackendId != null,
        });
      } catch (validationErr) {
        window.alert(
          `Cannot save yet. Missing / invalid:\n${validationErr.message}\n\nFill in the required fields and try again.`,
        );
        return;
      }

      try {
        const saved = existingBackendId != null
          ? await updateProgram(existingBackendId, payload)
          : await createProgram(payload);

        const backendId = Number(saved?.id);
        if (Number.isFinite(backendId)) {
          if (isNew || String(backendId) !== String(listingId)) {
            navigate(`/programs/${backendId}`, { replace: true });
          }
          window.alert(
            `Listing saved to Atlas (program #${backendId}). Open "My listings" to see it.`,
          );
        } else {
          window.alert("Backend returned an unexpected response. Your edits may not have saved.");
        }
      } catch (apiErr) {
        const msg = apiErr?.message || String(apiErr);
        window.alert(`Save failed:\n${msg}\n\nFix the issue and try again.`);
      }
    } finally {
      setSaveBusy(false);
    }
  }

  async function onImportFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type === "application/pdf") {
      window.alert(
        "Automatic PDF parsing is not enabled in the browser yet. Open the PDF, copy the text, and paste it into the box above, then click “Parse & fill fields”. A future version could add server-side PDF text extraction only—still rule-based, no autonomous agents.",
      );
      return;
    }
    try {
      const text = await file.text();
      setPasteBox(text);
    } catch {
      window.alert("Could not read this file as text. Try a .txt file or paste from a PDF.");
    }
  }

  const statusPill =
    form.listingStatus === "live"
      ? "Live — accepting applications"
      : form.listingStatus === "draft"
        ? "Draft — not visible to applicants"
        : "Closed";

  return (
    <div className="rps-page">
      <nav className="rps-breadcrumb" aria-label="Breadcrumb">
        <Link to="/listings">My listings</Link>
        <span className="rps-breadcrumb-sep">›</span>
        <span>{isNew ? "New listing" : "Edit listing"}</span>
      </nav>

      <div className="rps-save-bar" role="region" aria-label="Save listing">
        <div className="rps-save-bar-copy">
          <strong>Save your work</strong>
          <span className="rps-save-bar-hint">
            All fields are stored in Supabase (<code>Program.listing_details</code> JSON). Required for
            save: <em>program title</em>, <em>degree level</em>, and <em>entry term like "Fall 2026"</em>.
            Open <Link to="/listings">My listings</Link> to see every listing you have saved.
          </span>
        </div>
        <div className="rps-save-bar-actions">
          <button
            type="button"
            className="button"
            disabled={saveBusy || loadState === "loading"}
            onClick={saveListing}
          >
            {saveBusy ? "Saving…" : "Save listing"}
          </button>
          <Link to="/listings" className="button button-secondary">
            Back to My listings
          </Link>
        </div>
      </div>

      {loadState === "loading" ? (
        <p className="rps-help" role="status">Loading listing from the server…</p>
      ) : null}
      {loadState === "error" ? (
        <p className="rps-help" role="alert" style={{ color: "var(--danger, #b91c1c)" }}>
          {loadError}
        </p>
      ) : null}

      <ApplyTemplatePanel listingId={listingId} isNew={isNew} />

      <section className="rps-panel rps-import-panel" aria-label="Import from text">
        <h2 className="rps-section-title">Paste or upload text</h2>
        <p className="rps-help">
          Paste a brochure, website copy, or bullet list; or paste a public program URL below and load text via the server (avoids browser CORS). Extraction uses
          trafilatura + rules—heavy JavaScript sites may return incomplete text; copy-paste is still the fallback. PDFs: copy text out manually for now.
        </p>
        <div className="rps-import-url-row">
          <input
            type="url"
            className="rps-import-url-input"
            placeholder="https://… (public program / graduate catalog page)"
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            aria-label="Program page URL"
          />
          <button type="button" className="button button-secondary" disabled={importLoading} onClick={onFetchFromUrl}>
            {importLoading ? "Loading…" : "Load page text"}
          </button>
        </div>
        <textarea
          className="rps-textarea rps-import-textarea"
          rows={5}
          placeholder="Paste plain text from a brochure or site (copy/paste). Works best with GPA, TOEFL/IELTS, GRE, fees, deadlines, funding, contact email, or URLs…"
          value={pasteBox}
          onChange={(e) => setPasteBox(e.target.value)}
        />
        <div className="rps-import-actions">
          <button type="button" className="button" onClick={applyParsedPaste}>
            Parse &amp; fill fields
          </button>
          <label className="rps-file-native">
            <span className="rps-file-native-label">Text file (.txt)</span>
            <input type="file" accept=".txt,text/plain" onChange={onImportFile} />
          </label>
          <label className="rps-file-native">
            <span className="rps-file-native-label">PDF (opens alert — copy text from PDF)</span>
            <input type="file" accept=".pdf,application/pdf" onChange={onImportFile} />
          </label>
        </div>
      </section>

      <header className="rps-header">
        <div className="rps-header-main">
          <h1 className="rps-title">{form.programTitle || "Untitled program"}</h1>
          <p className="rps-subtitle">
            {school} · {dept}
          </p>
          <div className="rps-header-status-row">
            <span className="rps-status-pill">{statusPill}</span>
            <label className="rps-status-select-label">
              <span className="rps-status-select-text">Listing status</span>
              <select
                className="rps-select"
                value={form.listingStatus}
                onChange={setField("listingStatus")}
                aria-label="Listing status"
              >
                <option value="draft">Draft — not visible to applicants</option>
                <option value="live">Live — accepting applications</option>
                <option value="closed">Closed</option>
              </select>
            </label>
          </div>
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
                <input className="rps-input" value={form.programTitle} onChange={setField("programTitle")} />
              </label>
              <label className="rps-field">
                Degree level
                <input className="rps-input" value={form.degreeLevel} onChange={setField("degreeLevel")} />
              </label>
              <label className="rps-field">
                Entry term
                <input className="rps-input" value={form.entryTerm} onChange={setField("entryTerm")} />
              </label>
              <label className="rps-field">
                Subject / major
                <input
                  className="rps-input"
                  value={form.major}
                  onChange={setField("major")}
                  placeholder="e.g. Computer Science"
                />
              </label>
              <label className="rps-field">
                Country
                <input
                  className="rps-input"
                  value={form.country}
                  onChange={setField("country")}
                  placeholder="e.g. USA"
                />
              </label>
              <label className="rps-field">
                City
                <input
                  className="rps-input"
                  value={form.city}
                  onChange={setField("city")}
                  placeholder="e.g. New York"
                />
              </label>
              <label className="rps-field">
                Application deadline
                <input
                  className="rps-input"
                  type="date"
                  value={form.deadline}
                  onChange={setField("deadline")}
                />
              </label>
              <label className="rps-field">
                Annual tuition (USD)
                <input
                  className="rps-input"
                  type="number"
                  min="0"
                  step="100"
                  value={form.tuition}
                  onChange={setField("tuition")}
                  placeholder="e.g. 65000"
                />
              </label>
              <label className="rps-field">
                Est. living cost / year (USD)
                <input
                  className="rps-input"
                  type="number"
                  min="0"
                  step="100"
                  value={form.livingCost}
                  onChange={setField("livingCost")}
                  placeholder="e.g. 24000"
                />
              </label>
            </div>
            <label className="rps-field rps-field--block">
              Program description
              <div className="rps-textarea-wrap">
                <textarea className="rps-textarea" rows={6} value={form.programDescription} onChange={setField("programDescription")} />
              </div>
            </label>
            <label className="rps-field rps-field--block">
              Research areas / focus (tags)
              <input className="rps-input" value={form.researchTags} onChange={setField("researchTags")} />
            </label>
            <label className="rps-field rps-field--block">
              Program website URL
              <input className="rps-input" type="url" value={form.websiteUrl} onChange={setField("websiteUrl")} />
            </label>
          </section>

          <div ref={refRequirements} className="rps-requirements-wrap">
            <section className="rps-section rps-panel" id="rps-requirements">
              <h2 className="rps-section-title">Eligibility requirements</h2>
              <p className="rps-help">Prior degree, field background, tests, and English proficiency.</p>
              <div className="rps-field-grid">
                <label className="rps-field">
                  Prior degree required
                  <input className="rps-input" value={form.priorDegree} onChange={setField("priorDegree")} />
                </label>
                <label className="rps-field">
                  Acceptable majors / fields
                  <input className="rps-input" value={form.acceptableMajors} onChange={setField("acceptableMajors")} />
                </label>
              </div>
              <div className="rps-field-grid rps-field-grid--3">
                <label className="rps-field">
                  Minimum GPA (4.0 scale)
                  <input className="rps-input" value={form.minGpa} onChange={setField("minGpa")} />
                </label>
                <label className="rps-field">
                  GRE General
                  <input className="rps-input" value={form.greGeneral} onChange={setField("greGeneral")} />
                </label>
                <label className="rps-field">
                  GRE Subject
                  <input className="rps-input" value={form.greSubject} onChange={setField("greSubject")} />
                </label>
              </div>
              <div className="rps-field-grid">
                <label className="rps-field">
                  TOEFL iBT minimum
                  <input className="rps-input" value={form.toeflMin} onChange={setField("toeflMin")} />
                </label>
                <label className="rps-field">
                  IELTS Academic minimum
                  <input className="rps-input" value={form.ieltsMin} onChange={setField("ieltsMin")} />
                </label>
              </div>
              <label className="rps-field rps-field--block">
                English proficiency exemption
                <textarea className="rps-textarea" rows={2} value={form.englishExemption} onChange={setField("englishExemption")} />
              </label>
            </section>

            <section className="rps-section rps-panel" id="rps-deadlines">
              <h2 className="rps-section-title">Application deadlines</h2>
              <p className="rps-help">One line per round or free-form notes. Widen the box by dragging the corner.</p>
              <div className="rps-textarea-wrap">
                <textarea className="rps-textarea" rows={8} value={form.deadlinesText} onChange={setField("deadlinesText")} />
              </div>
            </section>
          </div>

          <section ref={refDocuments} className="rps-section rps-panel" id="rps-documents">
            <h2 className="rps-section-title">Required documents</h2>
            <p className="rps-help">Policy text shown to applicants; edit freely. Paste full bullets here if auto-parse missed headings like “Program details”.</p>
            <div className="rps-textarea-wrap">
              <textarea className="rps-textarea" rows={14} value={form.documentsSectionText} onChange={setField("documentsSectionText")} />
            </div>
          </section>

          <section ref={refQuestions} className="rps-section rps-panel" id="rps-questions">
            <h2 className="rps-section-title">Program-specific questions</h2>
            <p className="rps-help">Describe essay prompts and question types.</p>
            <div className="rps-textarea-wrap">
              <textarea className="rps-textarea" rows={14} value={form.questionsSectionText} onChange={setField("questionsSectionText")} />
            </div>
          </section>

          <section ref={refReview} className="rps-section rps-panel" id="rps-review">
            <h2 className="rps-section-title">Evaluation rubric (committee weighting)</h2>
            <p className="rps-help">Weights should sum to 100% for your process.</p>
            <div className="rps-rubric">
              <RubricBar
                label="Research excellence & publications"
                pct={form.rubricResearch}
                onPctChange={(n) => setForm((f) => ({ ...f, rubricResearch: n }))}
              />
              <RubricBar label="Statement of purpose" pct={form.rubricSop} onPctChange={(n) => setForm((f) => ({ ...f, rubricSop: n }))} />
              <RubricBar
                label="Academic record (GPA + transcripts)"
                pct={form.rubricAcademic}
                onPctChange={(n) => setForm((f) => ({ ...f, rubricAcademic: n }))}
              />
              <RubricBar label="Letters of recommendation" pct={form.rubricLor} onPctChange={(n) => setForm((f) => ({ ...f, rubricLor: n }))} />
              <RubricBar label="Test scores (GRE / English)" pct={form.rubricTests} onPctChange={(n) => setForm((f) => ({ ...f, rubricTests: n }))} />
            </div>
          </section>

          <section className="rps-section rps-panel rps-panel--muted">
            <h2 className="rps-section-title">Supplemental postings (your uploads)</h2>
            <p className="rps-help">PDFs or notes you publish in addition to this listing.</p>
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
                  <td>
                    <input className="rps-input rps-input--inline" value={form.feeAmount} onChange={setField("feeAmount")} />
                  </td>
                </tr>
                <tr>
                  <th scope="row">Fee waiver</th>
                  <td>
                    <input className="rps-input rps-input--inline" value={form.feeWaiver} onChange={setField("feeWaiver")} />
                  </td>
                </tr>
                <tr>
                  <th scope="row">Funding</th>
                  <td>
                    <input className="rps-input rps-input--inline" value={form.funding} onChange={setField("funding")} />
                  </td>
                </tr>
                <tr>
                  <th scope="row">Stipend</th>
                  <td>
                    <input className="rps-input rps-input--inline" value={form.stipend} onChange={setField("stipend")} />
                  </td>
                </tr>
                <tr>
                  <th scope="row">Visibility</th>
                  <td>
                    <input className="rps-input rps-input--inline" value={form.visibilityLabel} onChange={setField("visibilityLabel")} />
                  </td>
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
                <input className="rps-input rps-input--block" type="email" value={form.contactEmail} onChange={setField("contactEmail")} />
              </li>
              <li>
                <strong>Director of Graduate Studies</strong>
                <br />
                <input className="rps-input rps-input--block" value={form.dgsName} onChange={setField("dgsName")} />
              </li>
              <li>
                <strong>Program coordinator</strong>
                <br />
                <input className="rps-input rps-input--block" value={form.coordinatorNote} onChange={setField("coordinatorNote")} />
              </li>
            </ul>
          </div>

          <div className="rps-widget">
            <h3 className="rps-widget-title">Key dates</h3>
            <textarea className="rps-textarea rps-textarea--compact" rows={6} value={form.keyDatesText} onChange={setField("keyDatesText")} />
          </div>

          <div className="rps-widget rps-widget--compliance">
            <h3 className="rps-widget-title">Compliance & policies</h3>
            <textarea className="rps-textarea rps-textarea--compact" rows={5} value={form.complianceIntro} onChange={setField("complianceIntro")} />
            <ul className="rps-compliance-list">
              <li>
                <a href="https://www.stanford.edu/site/nondiscrimination/" target="_blank" rel="noreferrer">
                  Example nondiscrimination policy
                </a>
              </li>
              <li>
                <a href="https://www.harvard.edu/privacy-policy/" target="_blank" rel="noreferrer">
                  Example privacy policy
                </a>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

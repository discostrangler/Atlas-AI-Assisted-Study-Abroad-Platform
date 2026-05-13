import { useEffect, useMemo, useState } from "react";
import PageHero from "../components/PageHero";
import {
  cloneRequirementTemplate,
  createRequirementTemplate,
  deleteRequirementTemplate,
  listRequirementTemplates,
  updateRequirementTemplate,
} from "../api/sprint7Api";

const EMPTY_DRAFT = {
  name: "",
  description: "",
  documents: [{ key: "transcript", label: "Official transcript", required: true }],
  rubric: [{ key: "research", label: "Research fit", weight_pct: 30 }],
  deadlines: [{ key: "submission", label: "Submission", offset_days: 0 }],
};

function ItemEditor({ items, onChange, fields, label }) {
  function update(index, key, value) {
    const next = items.map((row, i) => (i === index ? { ...row, [key]: value } : row));
    onChange(next);
  }
  function add() {
    onChange([...items, fields.reduce((acc, f) => ({ ...acc, [f.key]: f.default ?? "" }), {})]);
  }
  function remove(index) {
    onChange(items.filter((_, i) => i !== index));
  }
  return (
    <div className="template-item-group">
      <div className="template-item-group-header">
        <h4>{label}</h4>
        <button type="button" className="button button-tertiary" onClick={add}>+ Add</button>
      </div>
      {items.length === 0 && <p className="template-item-empty">No items.</p>}
      {items.map((row, idx) => (
        <div key={idx} className="template-item-row">
          {fields.map((f) => (
            <label key={f.key} className="template-item-field">
              <span>{f.label}</span>
              {f.type === "checkbox" ? (
                <input
                  type="checkbox"
                  checked={Boolean(row[f.key])}
                  onChange={(e) => update(idx, f.key, e.target.checked)}
                />
              ) : f.type === "number" ? (
                <input
                  type="number"
                  value={row[f.key] ?? 0}
                  onChange={(e) => update(idx, f.key, Number(e.target.value))}
                />
              ) : (
                <input
                  type="text"
                  value={row[f.key] ?? ""}
                  onChange={(e) => update(idx, f.key, e.target.value)}
                />
              )}
            </label>
          ))}
          <button type="button" className="button button-tertiary" onClick={() => remove(idx)}>
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}

export default function RequirementTemplatesPage() {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  async function refresh() {
    setLoading(true);
    try {
      const response = await listRequirementTemplates();
      setTemplates(response.templates || []);
      setError("");
    } catch (e) {
      setError(e.message || "Unable to load templates.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  function startEdit(template) {
    setEditingId(template.id);
    setDraft({
      name: template.name,
      description: template.description || "",
      documents: template.documents || [],
      rubric: template.rubric || [],
      deadlines: template.deadlines || [],
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
  }

  async function save() {
    setSaving(true);
    try {
      if (editingId) {
        const updated = await updateRequirementTemplate(editingId, draft);
        const tmpl = updated?.template || updated;
        if (tmpl && tmpl.id != null) {
          setTemplates((prev) => prev.map((t) => (t.id === editingId ? tmpl : t)));
        } else {
          await refresh();
        }
      } else {
        const created = await createRequirementTemplate(draft);
        const tmpl = created?.template || created;
        if (tmpl && tmpl.id != null) {
          setTemplates((prev) => [...prev, tmpl]);
        } else {
          await refresh();
        }
      }
      cancelEdit();
    } catch (e) {
      setError(e.message || "Unable to save template.");
    } finally {
      setSaving(false);
    }
  }

  async function clone(template, bumpVersion) {
    try {
      const cloned = await cloneRequirementTemplate(template.id, { bump_version: bumpVersion });
      const tmpl = cloned?.template || cloned;
      if (tmpl && tmpl.id != null) {
        setTemplates((prev) => [...prev, tmpl]);
      } else {
        await refresh();
      }
    } catch (e) {
      setError(e.message || "Unable to clone template.");
    }
  }

  async function remove(template) {
    if (!window.confirm(`Deactivate ${template.name} v${template.version}? Existing listings keep their pinned copy.`)) return;
    const snapshot = templates;
    setTemplates((prev) => prev.filter((t) => t.id !== template.id));
    try {
      await deleteRequirementTemplate(template.id);
    } catch (e) {
      setTemplates(snapshot);
      setError(e.message || "Unable to deactivate template.");
    }
  }

  const grouped = useMemo(() => {
    const buckets = new Map();
    for (const template of templates) {
      const arr = buckets.get(template.name) || [];
      arr.push(template);
      buckets.set(template.name, arr);
    }
    return Array.from(buckets.entries()).map(([name, group]) => ({
      name,
      versions: group.sort((a, b) => b.version - a.version),
    }));
  }, [templates]);

  return (
    <>
      <PageHero
        eyebrow="Admin"
        title="Requirement templates"
        summary="Reusable bundles of documents, rubric criteria, and deadline patterns. Recruiters apply a template to any listing in one step; cloning bumps the version so live listings stay pinned to what they were built against."
      />

      {error && <p className="applications-empty">{error}</p>}

      <section className="template-editor-card">
        <h2 className="template-editor-heading">{editingId ? "Edit template" : "New template"}</h2>
        <label className="template-editor-field">
          <span>Name</span>
          <input
            type="text"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            placeholder="e.g. STEM Master's standard"
          />
        </label>
        <label className="template-editor-field">
          <span>Description</span>
          <textarea
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            rows={2}
          />
        </label>

        <ItemEditor
          label="Documents"
          items={draft.documents}
          onChange={(documents) => setDraft({ ...draft, documents })}
          fields={[
            { key: "key", label: "Key", default: "" },
            { key: "label", label: "Label", default: "" },
            { key: "required", label: "Required", type: "checkbox", default: true },
          ]}
        />

        <ItemEditor
          label="Rubric criteria"
          items={draft.rubric}
          onChange={(rubric) => setDraft({ ...draft, rubric })}
          fields={[
            { key: "key", label: "Key", default: "" },
            { key: "label", label: "Label", default: "" },
            { key: "weight_pct", label: "Weight %", type: "number", default: 0 },
          ]}
        />

        <ItemEditor
          label="Deadline pattern"
          items={draft.deadlines}
          onChange={(deadlines) => setDraft({ ...draft, deadlines })}
          fields={[
            { key: "key", label: "Key", default: "" },
            { key: "label", label: "Label", default: "" },
            { key: "offset_days", label: "Offset days", type: "number", default: 0 },
          ]}
        />

        <div className="template-editor-actions">
          <button type="button" className="button" onClick={save} disabled={saving || !draft.name.trim()}>
            {saving ? "Saving…" : editingId ? "Save changes" : "Create template"}
          </button>
          {editingId && (
            <button type="button" className="button button-secondary" onClick={cancelEdit}>
              Cancel
            </button>
          )}
        </div>
      </section>

      <section className="template-list">
        <h2 className="template-list-heading">Existing templates</h2>
        {loading && <p className="applications-empty">Loading…</p>}
        {!loading && grouped.length === 0 && (
          <p className="applications-empty">No templates yet — start with the form above.</p>
        )}
        {grouped.map((group) => (
          <article key={group.name} className="template-group">
            <h3 className="template-group-name">{group.name}</h3>
            <div className="template-group-versions">
              {group.versions.map((template) => (
                <div key={template.id} className="template-version-card">
                  <header className="template-version-header">
                    <span className="template-version-pill">v{template.version}</span>
                    <span className="template-version-counts">
                      {template.documents.length} docs · {template.rubric.length} rubric · {template.deadlines.length} deadlines
                    </span>
                  </header>
                  {template.description && <p className="template-version-description">{template.description}</p>}
                  <div className="template-version-actions">
                    <button type="button" className="button button-secondary" onClick={() => startEdit(template)}>
                      Edit
                    </button>
                    <button type="button" className="button button-secondary" onClick={() => clone(template, false)}>
                      Clone
                    </button>
                    <button type="button" className="button button-secondary" onClick={() => clone(template, true)}>
                      New version
                    </button>
                    <button type="button" className="button button-tertiary" onClick={() => remove(template)}>
                      Deactivate
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </article>
        ))}
      </section>
    </>
  );
}

import { useEffect, useRef, useState } from "react";
import ConfirmModal from "./ConfirmModal";
import {
  createRecruiterApplicationDetail,
  deleteRecruiterApplicationDetail,
  listRecruiterApplicationDetails,
  updateRecruiterApplicationDetail,
  updateRecruiterApplicationDetailMultipart,
} from "../api/recruiterApi";

export default function RecruiterApplicationDetailsSection() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({ title: "", program_name: "", body: "" });
  const [confirmDelete, setConfirmDelete] = useState({ open: false, id: null });
  const createFileRef = useRef(null);
  const [createFileName, setCreateFileName] = useState("");
  const editFileRef = useRef(null);
  const [editFileName, setEditFileName] = useState("");

  async function load() {
    setError("");
    try {
      const data = await listRecruiterApplicationDetails();
      setItems(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = (fd.get("title") || "").toString().trim();
    if (!title) return;
    setCreating(true);
    try {
      await createRecruiterApplicationDetail(fd);
      e.target.reset();
      setCreateFileName("");
      await load();
    } catch (err) {
      alert(err.message);
    } finally {
      setCreating(false);
    }
  }

  function startEdit(row) {
    setEditingId(row.id);
    setEditDraft({
      title: row.title,
      program_name: row.program_name || "",
      body: row.body || "",
    });
    setEditFileName("");
  }

  async function saveEdit() {
    if (!editingId) return;
    const t = editDraft.title.trim();
    if (!t) {
      alert("Title is required.");
      return;
    }
    try {
      const file = editFileRef.current?.files?.[0];
      if (file) {
        const fd = new FormData();
        fd.append("title", t);
        fd.append("program_name", editDraft.program_name);
        fd.append("body", editDraft.body);
        fd.append("file", file);
        await updateRecruiterApplicationDetailMultipart(editingId, fd);
      } else {
        await updateRecruiterApplicationDetail(editingId, {
          title: t,
          program_name: editDraft.program_name,
          body: editDraft.body,
        });
      }
      setEditingId(null);
      setEditFileName("");
      await load();
    } catch (err) {
      alert(err.message);
    }
  }

  async function clearAttachment(id) {
    try {
      await updateRecruiterApplicationDetail(id, { clear_attachment: true });
      await load();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <>
      <section className="planner-panel recruiter-details-panel">
        <h2 className="recruiter-details-heading">Add supplemental posting</h2>
        <p className="page-summary" style={{ marginTop: 0, marginBottom: "1rem" }}>
          Optional: publish extra PDFs or notes (e.g. department-specific addenda) beyond the program template below.
        </p>
        <form className="recruiter-detail-create-form" onSubmit={handleCreate} encType="multipart/form-data">
          <div className="recruiter-detail-form-grid">
            <label className="recruiter-detail-label">
              <span className="recruiter-detail-label-row">
                Title<span className="recruiter-detail-required"> *</span>
              </span>
              <input name="title" required placeholder="e.g. EECS addendum Fall 2026" className="recruiter-detail-input" />
            </label>
            <label className="recruiter-detail-label">
              Program name (optional)
              <input name="program_name" placeholder="e.g. Ph.D. Computer Science" className="recruiter-detail-input" />
            </label>
          </div>
          <label className="recruiter-detail-label recruiter-detail-label-block">
            Description (optional)
            <textarea name="body" rows={4} placeholder="Short note for internal or applicant-facing context…" className="recruiter-detail-textarea" />
          </label>
          <div className="applications-upload-file-wrap recruiter-detail-file-row">
            <button
              type="button"
              className="button button-secondary applications-upload-choose-btn"
              onClick={() => createFileRef.current?.click()}
            >
              Choose file
            </button>
            <input
              ref={createFileRef}
              type="file"
              name="file"
              accept=".pdf,.doc,.docx,.txt"
              className="applications-upload-file-hidden"
              onChange={(e) => setCreateFileName(e.target.files?.[0]?.name || "")}
            />
            <p className="applications-upload-file-name">{createFileName || "No file chosen"}</p>
            <button type="submit" className="button" disabled={creating}>
              {creating ? "Saving…" : "Upload & create"}
            </button>
          </div>
        </form>
      </section>

      <section className="planner-panel recruiter-details-list-panel">
        <h2 className="recruiter-details-heading">Your supplemental postings</h2>
        {loading && <p className="applications-empty">Loading…</p>}
        {error && <p className="applications-empty">Error: {error}</p>}
        {!loading && !error && items.length === 0 && (
          <p className="applications-empty">None yet. Optional uploads appear here.</p>
        )}
        {!loading && !error && items.length > 0 && (
          <ul className="recruiter-detail-card-list">
            {items.map((row) => (
              <li key={row.id} className="recruiter-detail-card">
                {editingId === row.id ? (
                  <div className="recruiter-detail-edit">
                    <div className="recruiter-detail-form-grid">
                      <label className="recruiter-detail-label">
                        Title
                        <input
                          className="recruiter-detail-input"
                          value={editDraft.title}
                          onChange={(e) => setEditDraft((d) => ({ ...d, title: e.target.value }))}
                        />
                      </label>
                      <label className="recruiter-detail-label">
                        Program name
                        <input
                          className="recruiter-detail-input"
                          value={editDraft.program_name}
                          onChange={(e) => setEditDraft((d) => ({ ...d, program_name: e.target.value }))}
                        />
                      </label>
                    </div>
                    <label className="recruiter-detail-label recruiter-detail-label-block">
                      Description
                      <textarea
                        className="recruiter-detail-textarea"
                        rows={4}
                        value={editDraft.body}
                        onChange={(e) => setEditDraft((d) => ({ ...d, body: e.target.value }))}
                      />
                    </label>
                    <div className="applications-upload-file-wrap">
                      <button
                        type="button"
                        className="button button-secondary applications-upload-choose-btn"
                        onClick={() => editFileRef.current?.click()}
                      >
                        Replace file
                      </button>
                      <input
                        ref={editFileRef}
                        type="file"
                        accept=".pdf,.doc,.docx,.txt"
                        className="applications-upload-file-hidden"
                        onChange={(e) => setEditFileName(e.target.files?.[0]?.name || "")}
                      />
                      <p className="applications-upload-file-name">{editFileName || row.attachment_original_name || "No new file"}</p>
                    </div>
                    <div className="recruiter-detail-edit-actions">
                      <button type="button" className="button button-secondary" onClick={() => setEditingId(null)}>
                        Cancel
                      </button>
                      <button type="button" className="button" onClick={saveEdit}>
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="recruiter-detail-card-header">
                      <div>
                        <h3 className="recruiter-detail-card-title">{row.title}</h3>
                        {row.program_name && <p className="recruiter-detail-card-program">{row.program_name}</p>}
                        <p className="recruiter-detail-card-meta">
                          Updated {row.updated_at ? new Date(row.updated_at).toLocaleString() : "—"}
                        </p>
                      </div>
                      <div className="recruiter-detail-card-actions">
                        <button type="button" className="button button-secondary" onClick={() => startEdit(row)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          className="button button-secondary"
                          onClick={() => setConfirmDelete({ open: true, id: row.id })}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    {row.body && <p className="recruiter-detail-card-body">{row.body}</p>}
                    {row.attachment_url && (
                      <div className="recruiter-detail-attachment">
                        <a href={row.attachment_url} target="_blank" rel="noreferrer" className="recruiter-detail-attachment-link">
                          {row.attachment_original_name || "Download attachment"}
                        </a>
                        <button type="button" className="button-link" onClick={() => clearAttachment(row.id)}>
                          Remove file
                        </button>
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmModal
        open={confirmDelete.open}
        message="Delete this posting? This cannot be undone."
        confirmLabel="Delete"
        onConfirm={async () => {
          const id = confirmDelete.id;
          setConfirmDelete({ open: false, id: null });
          if (!id) return;
          try {
            await deleteRecruiterApplicationDetail(id);
            await load();
          } catch (err) {
            alert(err.message);
          }
        }}
        onCancel={() => setConfirmDelete({ open: false, id: null })}
      />
    </>
  );
}

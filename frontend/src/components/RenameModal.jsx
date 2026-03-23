import { useEffect, useRef, useState } from "react";

export default function RenameModal({ open, title = "Rename file", defaultValue = "", onConfirm, onCancel }) {
  const [value, setValue] = useState(defaultValue);
  const [error, setError] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setValue(defaultValue);
      setError("");
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open, defaultValue]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === "Escape") onCancel?.();
      if (e.key === "Enter") {
        const trimmed = value?.trim();
        if (trimmed) onConfirm?.(trimmed);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onCancel, onConfirm, value]);

  function handleConfirm() {
    const trimmed = value?.trim();
    if (!trimmed) {
      setError("Name cannot be empty.");
      return;
    }
    setError("");
    onConfirm?.(trimmed);
  }

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rename-modal-title"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(0,0,0,0.4)",
        backdropFilter: "blur(4px)",
      }}
      onClick={onCancel}
    >
      <div
        className="confirm-modal-panel"
        style={{
          padding: "1.5rem 1.75rem",
          maxWidth: 380,
          minWidth: 320,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="rename-modal-title" style={{ margin: "0 0 1rem", fontSize: "1.1rem", fontWeight: 600 }}>
          {title}
        </h3>
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError("");
          }}
          placeholder="File name"
          className="rename-modal-input"
          style={{
            marginBottom: error ? "0.5rem" : "1.25rem",
          }}
          aria-label="New file name"
          aria-invalid={!!error}
        />
        {error && (
          <p style={{ margin: "0 0 1.25rem", fontSize: "0.85rem", color: "var(--color-error, #c33)" }}>{error}</p>
        )}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
          <button type="button" className="button button-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="button" onClick={handleConfirm}>
            OK
          </button>
        </div>
      </div>
    </div>
  );
}

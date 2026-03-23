import { useEffect } from "react";

export default function ConfirmModal({ open, title, message, confirmLabel = "OK", cancelLabel = "Cancel", onConfirm, onCancel }) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === "Escape") onCancel?.();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onCancel]);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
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
          minWidth: 280,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <h3 id="confirm-modal-title" style={{ margin: "0 0 0.5rem", fontSize: "1.1rem", fontWeight: 600 }}>
            {title}
          </h3>
        )}
        <p style={{ margin: "0 0 1.25rem", color: "var(--text-muted)", lineHeight: 1.5 }}>{message}</p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
          <button type="button" className="button button-secondary" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="button" className="button" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

import { useState, useRef, useEffect } from "react";

function appDisplayText(app, includeDdl = false) {
  const base = `${app.program?.name || ""} — ${app.program?.university || ""}`.trim();
  if (includeDdl && app.due_date_display) return `${base} · DDL ${app.due_date_display}`;
  return base || "Unknown";
}

function matchesQuery(app, q) {
  if (!q || !q.trim()) return true;
  const lower = q.toLowerCase().trim();
  const text = `${app.program?.name || ""} ${app.program?.university || ""} ${app.program?.country || ""}`.toLowerCase();
  return text.includes(lower);
}

export default function ApplicationSearchPicker({ apps, value, onChange, placeholder = "Type to search…", includeDdl = false, id, "aria-label": ariaLabel }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const containerRef = useRef(null);
  const listRef = useRef(null);

  const selected = apps.find((a) => String(a.id) === String(value));
  const filtered = apps.filter((a) => matchesQuery(a, query));
  const displayValue = open ? query : selected ? appDisplayText(selected, includeDdl) : "";

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (open && listRef.current && focusedIndex >= 0) {
      const el = listRef.current.children[focusedIndex];
      if (el) el.scrollIntoView({ block: "nearest" });
    }
  }, [focusedIndex, open]);

  function handleSelect(app) {
    onChange(app.id);
    setQuery("");
    setFocusedIndex(-1);
    setOpen(false);
  }

  function handleKeyDown(e) {
    if (!open) {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
        e.preventDefault();
        setOpen(true);
        setFocusedIndex(0);
      }
      return;
    }
    if (e.key === "Escape") {
      setOpen(false);
      setFocusedIndex(-1);
      setQuery("");
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocusedIndex((i) => (i < filtered.length - 1 ? i + 1 : i));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocusedIndex((i) => (i > 0 ? i - 1 : -1));
      return;
    }
    if (e.key === "Enter" && focusedIndex >= 0 && filtered[focusedIndex]) {
      e.preventDefault();
      handleSelect(filtered[focusedIndex]);
    }
  }

  return (
    <div className={`application-search-picker ${open ? "open" : ""}`} ref={containerRef}>
      <div className="application-search-picker-row">
        <input
          id={id}
          type="text"
          value={displayValue}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setFocusedIndex(0);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-autocomplete="list"
          role="combobox"
          className="application-search-input"
        />
        <button
          type="button"
          className="application-search-picker-trigger"
          onClick={() => setOpen((o) => !o)}
          aria-label={open ? "Close list" : "Open list"}
          tabIndex={-1}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </div>
      {open && (
        <ul
          ref={listRef}
          className="application-search-dropdown"
          role="listbox"
        >
          {filtered.length === 0 ? (
            <li className="application-search-empty">No matches</li>
          ) : (
            filtered.map((app, i) => (
              <li
                key={app.id}
                role="option"
                aria-selected={String(app.id) === String(value)}
                className={`application-search-option ${i === focusedIndex ? "focused" : ""}`}
                onMouseEnter={() => setFocusedIndex(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(app);
                }}
              >
                {appDisplayText(app, includeDdl)}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

import { useEffect, useState, useRef } from "react";
import "../styles/components/eventModal.css";
import { parseEventWithAI, isGuest } from "../services/api";

function toLocalInputValue(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const CATEGORIES = ["lecture", "assignment", "society", "personal"];
const REPEATS = ["none", "daily", "weekly", "monthly"];

const EXAMPLES = [
  "Gym every Tuesday and Thursday at 6pm for 1 hour",
  "COMP16412 lecture Monday 10am–12pm weekly",
  "Dentist appointment next Friday at 2:30pm",
];

export default function EventModal({
  open,
  mode,
  initialStart,
  initialEnd,
  eventToEdit,
  onClose,
  onSave,
  onDelete,
}) {
  const [form, setForm] = useState({
    title: "",
    category: "lecture",
    start: "",
    end: "",
    location: "",
    repeat: "none",
    repeatUntil: "",
  });
  const [error, setError] = useState("");
  // null = normal form; "edit" / "delete" = asking whether to apply to this event or the whole series
  const [scopePrompt, setScopePrompt] = useState(null);
  const [busy, setBusy] = useState(false);

  // AI parse state
  const [aiText, setAiText] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiSuccess, setAiSuccess] = useState(false);
  const aiInputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setError("");
    setScopePrompt(null);
    setBusy(false);
    setAiText("");
    setAiError("");
    setAiSuccess(false);

    if (mode === "edit" && eventToEdit) {
      setForm({
        title: eventToEdit.title ?? "",
        category: eventToEdit.category ?? "lecture",
        start: toLocalInputValue(new Date(eventToEdit.start)),
        end: toLocalInputValue(new Date(eventToEdit.end)),
        location: eventToEdit.location ?? "",
        repeat: eventToEdit.repeat ?? "none",
        repeatUntil: eventToEdit.repeatUntil ?? "",
      });
      return;
    }

    const s = initialStart ?? new Date();
    const e = initialEnd ?? new Date(s.getTime() + 60 * 60 * 1000);
    setForm({
      title: "",
      category: "lecture",
      start: toLocalInputValue(s),
      end: toLocalInputValue(e),
      location: "",
      repeat: "none",
      repeatUntil: "",
    });
  }, [open, mode, eventToEdit, initialStart, initialEnd]);

  async function handleAIParse() {
    if (!aiText.trim()) return;
    setAiLoading(true);
    setAiError("");
    setAiSuccess(false);

    try {
      const parsed = await parseEventWithAI(aiText.trim());
      const start = parsed.start ? new Date(parsed.start) : null;
      const end = parsed.end ? new Date(parsed.end) : null;

      setForm((f) => ({
        title: parsed.title ?? "",
        category: CATEGORIES.includes(parsed.category) ? parsed.category : "personal",
        start: start && !Number.isNaN(start.getTime()) ? toLocalInputValue(start) : f.start,
        end: end && !Number.isNaN(end.getTime()) ? toLocalInputValue(end) : f.end,
        location: parsed.location ?? "",
        repeat: REPEATS.includes(parsed.repeat) ? parsed.repeat : "none",
        repeatUntil: /^\d{4}-\d{2}-\d{2}$/.test(parsed.repeat_until ?? "") ? parsed.repeat_until : "",
      }));
      setAiSuccess(true);
      setTimeout(() => setAiSuccess(false), 2500);
    } catch (err) {
      setAiError(isGuest() ? err.message : "Couldn't parse that — try rephrasing.");
    } finally {
      setAiLoading(false);
    }
  }

  function handleAIKeyDown(e) {
    if (e.key === "Enter") handleAIParse();
  }

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
  }

  const isRecurringEdit = mode === "edit" && Boolean(eventToEdit?.recurringId);

  // Returns the payload, or null after showing a validation error.
  function validatedPayload() {
    const startDate = new Date(form.start);
    const endDate = new Date(form.end);

    if (!form.title.trim()) { setError("Title is required."); return null; }
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setError("Please enter valid start/end."); return null;
    }
    if (endDate <= startDate) { setError("End time must be after start time."); return null; }
    if (form.repeat !== "none" && form.repeatUntil && new Date(`${form.repeatUntil}T23:59:59`) < startDate) {
      setError("\"Repeat until\" must be on or after the start date."); return null;
    }

    return {
      title: form.title.trim(),
      category: form.category,
      location: form.location.trim(),
      start: startDate.toISOString(),
      end: endDate.toISOString(),
      repeat: form.repeat,
      repeatUntil: form.repeat !== "none" ? form.repeatUntil : "",
    };
  }

  async function run(action) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setScopePrompt(null);
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function save(scope) {
    const payload = validatedPayload();
    if (!payload) { setScopePrompt(null); return; }
    run(() => onSave(payload, scope));
  }

  function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!validatedPayload()) return;
    if (isRecurringEdit) { setScopePrompt("edit"); return; }
    save(null);
  }

  function handleDeleteClick() {
    if (isRecurringEdit) { setScopePrompt("delete"); return; }
    if (!window.confirm("Delete this event?")) return;
    run(() => onDelete("this"));
  }

  function chooseScope(scope) {
    if (scopePrompt === "delete") run(() => onDelete(scope));
    else save(scope);
  }

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e) { if (e.key === "Escape") onClose(); }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  if (scopePrompt) {
    const deleting = scopePrompt === "delete";
    return (
      <div className="modal" role="dialog" aria-modal="true" onMouseDown={onClose}>
        <div className="modal__panel" onMouseDown={(e) => e.stopPropagation()}>
          <div className="modal__header">
            <h2 className="modal__title">{deleting ? "Delete recurring event" : "Edit recurring event"}</h2>
            <button className="modal__close" type="button" onClick={onClose}>✕</button>
          </div>
          <div className="form">
            <p className="recur__scope-desc">
              This event repeats. What do you want to {deleting ? "delete" : "edit"}?
            </p>
            <div className="recur__scope-btns">
              <button className="btn recur__scope-btn" type="button" disabled={busy} onClick={() => chooseScope("this")}>
                <span className="recur__scope-icon">📅</span>
                <span>This event only</span>
              </button>
              <button className="btn recur__scope-btn" type="button" disabled={busy} onClick={() => chooseScope("all")}>
                <span className="recur__scope-icon">🔁</span>
                <span>All events in series</span>
              </button>
            </div>
            {!deleting && (
              <p className="recur__scope-desc">
                &ldquo;This event only&rdquo; keeps it in the series unless you set it to &ldquo;Does not repeat&rdquo;.
              </p>
            )}
            <button className="btn" type="button" disabled={busy} onClick={() => setScopePrompt(null)}>← Cancel</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" onMouseDown={onClose}>
      <div className="modal__panel" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal__header">
          <h2 className="modal__title">{mode === "edit" ? "Edit event" : "Add event"}</h2>
          <button className="modal__close" type="button" onClick={onClose}>✕</button>
        </div>

        {/* ── AI Parse Bar (add mode only) ── */}
        {mode === "add" && (
          <div className="ai-bar">
            <div className="ai-bar__label">
              <span className="ai-bar__badge">✦ AI</span>
              <span className="ai-bar__hint">Describe your event in plain English</span>
            </div>
            <div className="ai-bar__row">
              <input
                ref={aiInputRef}
                className="ai-bar__input"
                type="text"
                value={aiText}
                onChange={(e) => { setAiText(e.target.value); setAiError(""); }}
                onKeyDown={handleAIKeyDown}
                placeholder={EXAMPLES[Math.floor(Date.now() / 10000) % EXAMPLES.length]}
                disabled={aiLoading}
              />
              <button
                className={`ai-bar__btn${aiLoading ? " ai-bar__btn--loading" : ""}${aiSuccess ? " ai-bar__btn--success" : ""}`}
                type="button"
                onClick={handleAIParse}
                disabled={aiLoading || !aiText.trim()}
                aria-label="Parse with AI"
              >
                {aiLoading ? (
                  <span className="ai-bar__spinner" />
                ) : aiSuccess ? (
                  "✓"
                ) : (
                  "→"
                )}
              </button>
            </div>
            {aiError && <p className="ai-bar__error">{aiError}</p>}
            {aiSuccess && <p className="ai-bar__success">Fields filled — check and save ↓</p>}
          </div>
        )}

        {/* ── Manual form ── */}
        <form className="form" onSubmit={handleSubmit}>
          <label className="field">
            <span className="field__label">Title</span>
            <input
              className="field__input"
              name="title"
              value={form.title}
              onChange={handleChange}
              placeholder="e.g. COMP11120 Lecture"
            />
          </label>

          <label className="field">
            <span className="field__label">Category</span>
            <select className="field__input" name="category" value={form.category} onChange={handleChange}>
              <option value="lecture">Lecture</option>
              <option value="assignment">Assignment</option>
              <option value="society">Society</option>
              <option value="personal">Personal</option>
            </select>
          </label>

          <div className="form__row">
            <label className="field">
              <span className="field__label">Start</span>
              <input className="field__input" type="datetime-local" name="start" value={form.start} onChange={handleChange} />
            </label>
            <label className="field">
              <span className="field__label">End</span>
              <input className="field__input" type="datetime-local" name="end" value={form.end} onChange={handleChange} />
            </label>
          </div>

          <label className="field">
            <span className="field__label">Location (optional)</span>
            <input
              className="field__input"
              name="location"
              value={form.location}
              onChange={handleChange}
              placeholder="e.g. Kilburn LT1"
            />
          </label>

          <div className="recur__row">
            <label className="field" style={{ flex: 1 }}>
              <span className="field__label">Repeat</span>
              <select className="field__input" name="repeat" value={form.repeat} onChange={handleChange}>
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </label>
            {form.repeat !== "none" && (
              <label className="field" style={{ flex: 1 }}>
                <span className="field__label">Repeat until</span>
                <input
                  className="field__input"
                  type="date"
                  name="repeatUntil"
                  value={form.repeatUntil}
                  onChange={handleChange}
                />
              </label>
            )}
          </div>

          {form.repeat !== "none" && (
            <div className="recur__badge">
              🔁 Repeats {form.repeat}{form.repeatUntil
                ? ` until ${new Date(`${form.repeatUntil}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
                : " (3 months)"}
            </div>
          )}

          {error && <div className="form__error">{error}</div>}

          <div className="form__actions">
            {mode === "edit" && (
              <button className="btn btn--danger" type="button" onClick={handleDeleteClick} disabled={busy}>Delete</button>
            )}
            <button className="btn" type="button" onClick={onClose}>Cancel</button>
            <button className="btn btn--primary" type="submit" disabled={busy}>
              {busy ? "Saving…" : mode === "edit" ? "Save changes" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
import { useEffect, useState, useRef } from "react";
import "../styles/components/eventModal.css";
import { parseEventWithAI, isGuest } from "../services/api";

function toLocalInputValue(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const CATEGORIES = ["lecture", "assignment", "society", "personal"];
const REPEATS = ["none", "daily", "weekly", "monthly"];

const CATEGORY_LABELS = {
  lecture: "Lecture",
  assignment: "Assignment",
  society: "Society",
  personal: "Personal",
};

const EXAMPLES = [
  "Gym every Tuesday and Thursday at 6pm for an hour",
  "COMP16412 lecture Mondays 10 till 12, weekly",
  "Dentist next Friday at 2:30pm",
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
      setAiError(isGuest() ? err.message : "Couldn't read that. Try adding a day and a time.");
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

    if (!form.title.trim()) { setError("Give the event a title."); return null; }
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setError("Add a start and end time."); return null;
    }
    if (endDate <= startDate) { setError("The end time needs to be after the start time."); return null; }
    if (form.repeat !== "none" && form.repeatUntil && new Date(`${form.repeatUntil}T23:59:59`) < startDate) {
      setError("\"Repeat until\" needs to be on or after the start date."); return null;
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
      setError(err.message || "That didn't save. Check your connection and try again.");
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
    const verb = deleting ? "Delete" : "Change";
    return (
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="scope-title" onMouseDown={onClose}>
        <div className="modal__panel modal__panel--narrow" onMouseDown={(e) => e.stopPropagation()}>
          <div className="modal__header">
            <h2 className="modal__title" id="scope-title">{deleting ? "Delete a repeating event" : "Edit a repeating event"}</h2>
            <button className="modal__close" type="button" aria-label="Close" onClick={onClose}>&times;</button>
          </div>
          <div className="form">
            <p className="modal__text">This event is part of a series. What should the {deleting ? "delete" : "change"} apply to?</p>
            <div className="scope">
              <button className="scope__opt" type="button" disabled={busy} onClick={() => chooseScope("this")}>
                <span className="scope__title">{verb} this event only</span>
                <span className="scope__hint">
                  {deleting ? "The rest of the series stays." : "It stays in the series unless you set it to \u201cDoes not repeat\u201d."}
                </span>
              </button>
              <button className="scope__opt" type="button" disabled={busy} onClick={() => chooseScope("all")}>
                <span className="scope__title">{verb} every event in the series</span>
                <span className="scope__hint">{deleting ? "Removes all of them from your timetable." : "Applies to past and future events."}</span>
              </button>
            </div>
            <div className="form__actions">
              <button className="btn btn--quiet" type="button" disabled={busy} onClick={() => setScopePrompt(null)}>Go back</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="event-title" onMouseDown={onClose}>
      <div className="modal__panel" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal__header">
          <h2 className="modal__title" id="event-title">{mode === "edit" ? "Edit event" : "New event"}</h2>
          <button className="modal__close" type="button" aria-label="Close" onClick={onClose}>&times;</button>
        </div>

        {/* Quick add: describe the event in a sentence (add mode only) */}
        {mode === "add" && (
          <div className="quick">
            <label className="quick__label" htmlFor="quick-input">Quick add</label>
            <p className="quick__hint">Write it the way you&rsquo;d say it and the details below fill themselves in.</p>
            <div className="quick__row">
              <input
                id="quick-input"
                ref={aiInputRef}
                className="field__input quick__input"
                type="text"
                value={aiText}
                onChange={(e) => { setAiText(e.target.value); setAiError(""); }}
                onKeyDown={handleAIKeyDown}
                placeholder={EXAMPLES[Math.floor(Date.now() / 10000) % EXAMPLES.length]}
                disabled={aiLoading}
              />
              <button
                className={`btn btn--primary quick__btn${aiSuccess ? " quick__btn--done" : ""}`}
                type="button"
                onClick={handleAIParse}
                disabled={aiLoading || !aiText.trim()}
              >
                {aiLoading ? "Reading\u2026" : aiSuccess ? "Filled in" : "Fill in"}
              </button>
            </div>
            {aiError && <p className="quick__msg quick__msg--error" role="alert">{aiError}</p>}
            {aiSuccess && <p className="quick__msg" role="status">Check the details, then save.</p>}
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
              placeholder="COMP11120 Lecture"
            />
          </label>

          <fieldset className="field cats">
            <legend className="field__label">Category</legend>
            <div className="cats__row">
              {CATEGORIES.map((c) => (
                <label key={c} className={`cats__opt${form.category === c ? " cats__opt--on" : ""}`}>
                  <input
                    className="sr-only"
                    type="radio"
                    name="category"
                    value={c}
                    checked={form.category === c}
                    onChange={handleChange}
                  />
                  <span className={`swatch swatch--${c}`} />
                  {CATEGORY_LABELS[c]}
                </label>
              ))}
            </div>
          </fieldset>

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
            <span className="field__label">Where <span className="field__opt">optional</span></span>
            <input
              className="field__input"
              name="location"
              value={form.location}
              onChange={handleChange}
              placeholder="Kilburn LT1"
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
            <p className="recur__note">
              Repeats {form.repeat}{form.repeatUntil
                ? ` until ${new Date(`${form.repeatUntil}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
                : " for the next 3 months"}.
            </p>
          )}

          {error && <div className="form__error" role="alert">{error}</div>}

          <div className="form__actions">
            {mode === "edit" && (
              <button className="btn btn--danger" type="button" onClick={handleDeleteClick} disabled={busy}>Delete event</button>
            )}
            <button className="btn btn--quiet" type="button" onClick={onClose}>Cancel</button>
            <button className="btn btn--primary" type="submit" disabled={busy}>
              {busy ? "Saving\u2026" : mode === "edit" ? "Save changes" : "Add to timetable"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
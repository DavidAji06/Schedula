// Save/delete logic shared by the week and month views, including recurring series.
import { createEvent, createEvents, updateEvent, updateEvents, replaceSeries, deleteEvent, deleteSeries } from "./api";

const DEFAULT_SERIES_MONTHS = 3;

// All occurrences from `start` up to repeatUntil (inclusive, local end of day), or 3 months if none.
export function buildSeries({ start, repeat, repeatUntil }) {
  if (repeat === "none") return [new Date(start)];
  const until = repeatUntil
    ? new Date(`${repeatUntil}T23:59:59`)
    : (() => { const d = new Date(start); d.setMonth(d.getMonth() + DEFAULT_SERIES_MONTHS); return d; })();

  const starts = [];
  let cursor = new Date(start);
  while (cursor <= until) {
    starts.push(cursor);
    const next = new Date(cursor);
    if (repeat === "daily") next.setDate(next.getDate() + 1);
    else if (repeat === "weekly") next.setDate(next.getDate() + 7);
    else if (repeat === "monthly") next.setMonth(next.getMonth() + 1);
    else break;
    cursor = next;
  }
  return starts;
}

function calendarDaysBetween(a, b) {
  const da = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const db = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((db - da) / 86_400_000);
}

function occurrences(fields, starts, durationMs, recurringId) {
  return starts.map((s) => ({
    ...fields,
    start: s.toISOString(),
    end: new Date(s.getTime() + durationMs).toISOString(),
    recurringId,
  }));
}

/**
 * Applies a save from EventModal and returns the new events array.
 * payload: { title, category, location, start, end, repeat, repeatUntil } (ISO start/end)
 * scope: null (add, or edit of a one-off event), "this" or "all" (edit of a recurring event)
 */
export async function saveEvent({ payload, scope, editingId, events }) {
  const { start, end, repeat, repeatUntil, ...fields } = payload;
  const startD = new Date(start);
  const durationMs = new Date(end) - startD;
  const repeatFields = { repeat, repeatUntil: repeat === "none" ? "" : repeatUntil };

  // ── Add ──
  if (!editingId) {
    if (repeat === "none") {
      const created = await createEvent({ ...fields, ...repeatFields, start, end, recurringId: null });
      return [...events, created];
    }
    const starts = buildSeries({ start: startD, repeat, repeatUntil });
    const created = await createEvents(occurrences({ ...fields, ...repeatFields }, starts, durationMs, crypto.randomUUID()));
    return [...events, ...created];
  }

  const original = events.find((e) => e.id === editingId);
  if (!original) throw new Error("This event no longer exists.");

  // ── Edit a one-off event ──
  if (!original.recurringId) {
    if (repeat === "none") {
      const updated = await updateEvent(editingId, { ...fields, ...repeatFields, start, end, recurringId: null });
      return events.map((e) => (e.id === editingId ? { ...e, ...updated } : e));
    }
    // Turned into a recurring event: replaced by a new series starting at its (new) start time.
    // Its countdown setting carries over to the first occurrence.
    const recurringId = crypto.randomUUID();
    const starts = buildSeries({ start: startD, repeat, repeatUntil });
    const series = occurrences({ ...fields, ...repeatFields }, starts, durationMs, recurringId);
    series[0].countdown = Boolean(original.countdown);
    // Tag the event with the new series id, then swap it for the full series in one atomic step.
    await updateEvent(editingId, { recurringId });
    let created;
    try {
      created = await replaceSeries(recurringId, series);
    } catch (err) {
      await updateEvent(editingId, { recurringId: null }).catch(() => {}); // undo the tag
      throw err;
    }
    return [...events.filter((e) => e.id !== editingId), ...created];
  }

  // ── Edit one occurrence of a series ──
  if (scope === "this") {
    const detach = repeat === "none";
    const changes = detach
      ? { ...fields, start, end, repeat: "none", repeatUntil: "", recurringId: null }
      : { ...fields, start, end }; // a single occurrence can't have its own repeat pattern
    const updated = await updateEvent(editingId, changes);
    return events.map((e) => (e.id === editingId ? { ...e, ...updated } : e));
  }

  // ── Edit the whole series ──
  const series = events
    .filter((e) => e.recurringId === original.recurringId)
    .sort((a, b) => new Date(a.start) - new Date(b.start));
  const origStart = new Date(original.start);
  const dayShift = calendarDaysBetween(origStart, startD);

  // Move an occurrence by the same number of days and onto the new time of day (DST-safe).
  const shift = (iso) => {
    const d = new Date(iso);
    d.setDate(d.getDate() + dayShift);
    d.setHours(startD.getHours(), startD.getMinutes(), 0, 0);
    return d;
  };

  const patternChanged =
    repeat !== (original.repeat ?? "none") || (repeatUntil || "") !== (original.repeatUntil || "");

  if (!patternChanged) {
    const updated = await updateEvents(series.map((e) => {
      const s = shift(e.start);
      return {
        id: e.id,
        ...fields,
        start: s.toISOString(),
        end: new Date(s.getTime() + durationMs).toISOString(),
      };
    }));
    const byId = new Map(updated.map((u) => [u.id, u]));
    return events.map((e) => (byId.has(e.id) ? { ...e, ...byId.get(e.id) } : e));
  }

  // Repeat pattern changed: rebuild the series from its (shifted) first occurrence,
  // replacing the old one in a single step so a failure leaves it untouched.
  const remaining = events.filter((e) => e.recurringId !== original.recurringId);
  const firstStart = shift(series[0].start);
  const starts = repeat === "none" ? [firstStart] : buildSeries({ start: firstStart, repeat, repeatUntil });
  const newId = repeat === "none" ? null : crypto.randomUUID();
  const created = await replaceSeries(original.recurringId, occurrences({ ...fields, ...repeatFields }, starts, durationMs, newId));
  return [...remaining, ...created];
}

// scope: "this" or "all" (only matters for recurring events). Returns the new events array.
export async function removeEvent({ editingId, scope, events }) {
  const ev = events.find((e) => e.id === editingId);
  if (!ev) return events;
  if (ev.recurringId && scope === "all") {
    await deleteSeries(ev.recurringId);
    return events.filter((e) => e.recurringId !== ev.recurringId);
  }
  await deleteEvent(editingId);
  return events.filter((e) => e.id !== editingId);
}

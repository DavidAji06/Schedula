const BASE_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

// Fired when the server rejects the stored token (expired / invalid).
export const AUTH_EXPIRED_EVENT = "schedula:auth-expired";

function getToken() {
  return localStorage.getItem("token");
}

export function isGuest() {
  return !getToken();
}

function authHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${getToken()}`,
  };
}

// Best human-readable message from an error response. FastAPI sends `detail` as a string,
// or as a list of {loc, msg} objects for validation errors (422); the body may not be JSON at all.
async function errorFrom(res, fallback) {
  let detail;
  try {
    detail = (await res.json()).detail;
  } catch {
    return fallback;
  }
  if (typeof detail === "string" && detail) return detail;
  if (Array.isArray(detail) && detail.length) {
    return detail
      .map((d) => {
        const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : null;
        const msg = (d.msg || "").replace(/^Value error, /, "");
        return field && field !== "body" ? `${field}: ${msg}` : msg;
      })
      .join(" ");
  }
  return fallback;
}

// fetch() that turns network failures into a readable error.
async function request(path, options, fallback) {
  try {
    return await fetch(`${BASE_URL}${path}`, options);
  } catch {
    throw new Error(`Can't reach the server. ${fallback}.`);
  }
}

// fetch() for authenticated endpoints: on 401 the token is cleared and the app is told to re-auth.
async function authFetch(path, options = {}, errorMessage = "Request failed") {
  const res = await request(path, { ...options, headers: authHeaders() }, errorMessage);
  if (res.status === 401) {
    localStorage.removeItem("token");
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    throw new Error("Your session has expired. Please sign in again.");
  }
  if (!res.ok) throw new Error(await errorFrom(res, errorMessage));
  return res.status === 204 ? null : res.json();
}

// ── Guest storage (no account: data lives in this browser only) ──
const GUEST_KEYS = { events: "guest_events", tasks: "guest_tasks" };

function guestLoad(kind) {
  try {
    return JSON.parse(localStorage.getItem(GUEST_KEYS[kind])) || [];
  } catch {
    return [];
  }
}

function guestSave(kind, items) {
  localStorage.setItem(GUEST_KEYS[kind], JSON.stringify(items));
}

function guestNextId(items) {
  return items.reduce((max, i) => Math.max(max, i.id), 0) + 1;
}

function guestCreateMany(kind, newItems, defaults, existing = guestLoad(kind)) {
  let nextId = guestNextId(existing);
  const created = newItems.map((item) => ({ ...defaults, ...item, id: nextId++ }));
  guestSave(kind, [...existing, ...created]);
  return created;
}

function guestCreate(kind, item, defaults) {
  return guestCreateMany(kind, [item], defaults)[0];
}

function guestUpdate(kind, id, changes) {
  const items = guestLoad(kind);
  const existing = items.find((i) => i.id === id);
  if (!existing) throw new Error("Not found");
  const updated = { ...existing, ...changes };
  guestSave(kind, items.map((i) => (i.id === id ? updated : i)));
  return updated;
}

function guestDelete(kind, predicate) {
  guestSave(kind, guestLoad(kind).filter((i) => !predicate(i)));
}

const EVENT_DEFAULTS = {
  category: "personal", location: "", repeat: "none", repeatUntil: "", recurringId: null, countdown: false,
};
const TASK_DEFAULTS = { priority: "medium", due: null, done: false };

// Auth
export async function registerUser(username, email, password) {
  const res = await request("/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, email, password }),
  }, "Registration failed");
  if (!res.ok) throw new Error(await errorFrom(res, "Registration failed"));
  return res.json();
}

export async function loginUser(email, password) {
  const res = await request("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  }, "Login failed");
  if (!res.ok) throw new Error(await errorFrom(res, "Login failed"));
  return res.json(); // { access_token, token_type }
}

export async function fetchCurrentUser() {
  return authFetch("/auth/me", {}, "Failed to fetch user"); // { id, username, email }
}

// Events
// The backend uses snake_case (recurring_id, repeat_until); the UI uses camelCase.
function eventFromApi({ recurring_id, repeat_until, ...rest }) {
  return { ...rest, recurringId: recurring_id ?? null, repeatUntil: repeat_until ?? "" };
}

function eventToApi({ recurringId, repeatUntil, ...rest }) {
  const out = { ...rest };
  if (recurringId !== undefined) out.recurring_id = recurringId;
  if (repeatUntil !== undefined) out.repeat_until = repeatUntil;
  return out;
}

export async function fetchEvents() {
  if (isGuest()) return guestLoad("events");
  return (await authFetch("/events/", {}, "Failed to fetch events")).map(eventFromApi);
}

export async function createEvent(event) {
  if (isGuest()) return guestCreate("events", event, EVENT_DEFAULTS);
  const data = await authFetch("/events/", { method: "POST", body: JSON.stringify(eventToApi(event)) }, "Failed to create event");
  return eventFromApi(data);
}

export async function updateEvent(id, event) {
  if (isGuest()) return guestUpdate("events", id, event);
  const data = await authFetch(`/events/${id}`, { method: "PUT", body: JSON.stringify(eventToApi(event)) }, "Failed to update event");
  return eventFromApi(data);
}

// Creates many events in one request; the server saves all of them or none.
export async function createEvents(events) {
  if (isGuest()) return guestCreateMany("events", events, EVENT_DEFAULTS);
  const data = await authFetch("/events/bulk", { method: "POST", body: JSON.stringify(events.map(eventToApi)) }, "Failed to create events");
  return data.map(eventFromApi);
}

// changes: [{ id, ...fields }]. All are applied, or none if any fails.
export async function updateEvents(changes) {
  if (isGuest()) {
    const items = guestLoad("events");
    const byId = new Map(items.map((i) => [i.id, i]));
    if (changes.some((c) => !byId.has(c.id))) throw new Error("Not found");
    const updated = changes.map((c) => ({ ...byId.get(c.id), ...c }));
    const updatedById = new Map(updated.map((u) => [u.id, u]));
    guestSave("events", items.map((i) => updatedById.get(i.id) ?? i));
    return updated;
  }
  const data = await authFetch("/events/bulk", { method: "PUT", body: JSON.stringify(changes.map(eventToApi)) }, "Failed to update events");
  return data.map(eventFromApi);
}

// Deletes a whole series and creates `events` in its place, in one step.
export async function replaceSeries(recurringId, events) {
  if (isGuest()) {
    const kept = guestLoad("events").filter((e) => e.recurringId !== recurringId);
    return guestCreateMany("events", events, EVENT_DEFAULTS, kept);
  }
  const data = await authFetch(
    `/events/series/${encodeURIComponent(recurringId)}`,
    { method: "PUT", body: JSON.stringify(events.map(eventToApi)) },
    "Failed to update series",
  );
  return data.map(eventFromApi);
}

export async function deleteEvent(id) {
  if (isGuest()) return guestDelete("events", (e) => e.id === id);
  await authFetch(`/events/${id}`, { method: "DELETE" }, "Failed to delete event");
}

export async function deleteSeries(recurringId) {
  if (isGuest()) return guestDelete("events", (e) => e.recurringId === recurringId);
  await authFetch(`/events/series/${encodeURIComponent(recurringId)}`, { method: "DELETE" }, "Failed to delete series");
}

// Tasks
export async function fetchTasks() {
  if (isGuest()) return guestLoad("tasks");
  return authFetch("/tasks/", {}, "Failed to fetch tasks");
}

export async function createTask(task) {
  if (isGuest()) return guestCreate("tasks", task, TASK_DEFAULTS);
  return authFetch("/tasks/", { method: "POST", body: JSON.stringify(task) }, "Failed to create task");
}

export async function updateTask(id, task) {
  if (isGuest()) return guestUpdate("tasks", id, task);
  return authFetch(`/tasks/${id}`, { method: "PUT", body: JSON.stringify(task) }, "Failed to update task");
}

export async function deleteTask(id) {
  if (isGuest()) return guestDelete("tasks", (t) => t.id === id);
  await authFetch(`/tasks/${id}`, { method: "DELETE" }, "Failed to delete task");
}

// AI (needs an account: the server's Gemini key isn't exposed to anonymous users)
export async function parseEventWithAI(text) {
  if (isGuest()) throw new Error("Sign in to use AI event parsing.");
  // Send the user's own date/time so "tomorrow" or "Friday" resolve in their timezone, not the server's.
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const weekday = now.toLocaleDateString("en-GB", { weekday: "long" });
  return authFetch(
    "/ai/parse-event",
    { method: "POST", body: JSON.stringify({ text, today, weekday, time }) },
    "Failed to parse event",
  );
}

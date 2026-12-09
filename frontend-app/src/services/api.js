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

// fetch() for authenticated endpoints: on 401 the token is cleared and the app is told to re-auth.
async function authFetch(path, options = {}, errorMessage = "Request failed") {
  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers: authHeaders() });
  if (res.status === 401) {
    localStorage.removeItem("token");
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    throw new Error("Your session has expired. Please sign in again.");
  }
  if (!res.ok) throw new Error(errorMessage);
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

function guestCreate(kind, item, defaults) {
  const items = guestLoad(kind);
  const created = { ...defaults, ...item, id: guestNextId(items) };
  guestSave(kind, [...items, created]);
  return created;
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
  const res = await fetch(`${BASE_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, email, password }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Registration failed");
  }
  return res.json();
}

export async function loginUser(email, password) {
  const res = await fetch(`${BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "", email, password }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Login failed");
  }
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

export async function deleteEvent(id) {
  if (isGuest()) return guestDelete("events", (e) => e.id === id);
  await authFetch(`/events/${id}`, { method: "DELETE" }, "Failed to delete event");
}

export async function deleteSeries(recurringId) {
  if (isGuest()) return guestDelete("events", (e) => e.recurringId === recurringId);
  await authFetch(`/events/series/${recurringId}`, { method: "DELETE" }, "Failed to delete series");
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
  return authFetch("/ai/parse-event", { method: "POST", body: JSON.stringify({ text }) }, "Failed to parse event");
}

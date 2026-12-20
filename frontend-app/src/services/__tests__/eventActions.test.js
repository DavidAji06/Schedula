import { describe, expect, it, vi } from "vitest";
import { buildSeries, removeEvent, saveEvent } from "../eventActions";

// Local-time ISO helper, so results don't depend on the machine's timezone.
const iso = (y, m, d, h, mi = 0) => new Date(y, m - 1, d, h, mi).toISOString();
const local = (e) => {
  const s = new Date(e.start);
  const en = new Date(e.end);
  return `${s.getMonth() + 1}/${s.getDate()} ${s.getHours()}-${en.getHours()}`;
};
const base = { title: "Lec", category: "lecture", location: "" };
const weekly = (overrides = {}) => ({
  ...base, start: iso(2027, 1, 4, 10), end: iso(2027, 1, 4, 11), repeat: "weekly", repeatUntil: "2027-01-25", ...overrides,
});
const add = (payload, events = []) => saveEvent({ payload, scope: null, editingId: null, events });
const stored = () => JSON.parse(localStorage.getItem("guest_events") ?? "[]");

describe("buildSeries", () => {
  it("includes the repeat-until day itself", () => {
    const starts = buildSeries({ start: new Date(2027, 0, 4, 10), repeat: "weekly", repeatUntil: "2027-01-25" });
    expect(starts.map((d) => d.getDate())).toEqual([4, 11, 18, 25]);
  });

  it("defaults to three months", () => {
    const starts = buildSeries({ start: new Date(2027, 0, 1, 10), repeat: "monthly", repeatUntil: "" });
    expect(starts.map((d) => d.getMonth())).toEqual([0, 1, 2, 3]);
  });

  it("returns one start for non-repeating events", () => {
    expect(buildSeries({ start: new Date(2027, 0, 1), repeat: "none" })).toHaveLength(1);
  });
});

describe("saveEvent (guest mode)", () => {
  it("adds a weekly series sharing one recurringId", async () => {
    const events = await add(weekly());
    expect(events.map(local)).toEqual(["1/4 10-11", "1/11 10-11", "1/18 10-11", "1/25 10-11"]);
    expect(new Set(events.map((e) => e.recurringId)).size).toBe(1);
    expect(stored()).toHaveLength(4);
  });

  it("'all' moves every occurrence by the same days and to the new time", async () => {
    let events = await add(weekly());
    events = await saveEvent({
      payload: weekly({ title: "Moved", start: iso(2027, 1, 12, 14), end: iso(2027, 1, 12, 16) }),
      scope: "all", editingId: events[1].id, events,
    });
    expect(events.map(local)).toEqual(["1/5 14-16", "1/12 14-16", "1/19 14-16", "1/26 14-16"]);
    expect(events.every((e) => e.title === "Moved")).toBe(true);
  });

  it("'all' with a new repeat pattern rebuilds the series", async () => {
    let events = await add(weekly());
    events = await saveEvent({
      payload: weekly({ repeat: "daily", repeatUntil: "2027-01-06" }),
      scope: "all", editingId: events[0].id, events,
    });
    expect(events.map(local)).toEqual(["1/4 10-11", "1/5 10-11", "1/6 10-11"]);
    expect(stored()).toHaveLength(3);
  });

  it("'this' with 'Does not repeat' detaches one occurrence", async () => {
    let events = await add(weekly());
    events = await saveEvent({
      payload: weekly({ title: "Solo", repeat: "none", repeatUntil: "" }), scope: "this", editingId: events[0].id, events,
    });
    expect(events.filter((e) => e.recurringId)).toHaveLength(3);
    expect(events.find((e) => e.title === "Solo")).toMatchObject({ recurringId: null, repeat: "none" });
  });

  it("turning a one-off event into a series keeps its countdown on the first occurrence", async () => {
    let events = await add({ ...base, start: iso(2027, 1, 5, 9), end: iso(2027, 1, 5, 10), repeat: "none", repeatUntil: "" });
    events = events.map((e) => ({ ...e, countdown: true }));
    localStorage.setItem("guest_events", JSON.stringify(events));
    events = await saveEvent({
      payload: { ...base, start: iso(2027, 1, 5, 9), end: iso(2027, 1, 5, 10), repeat: "monthly", repeatUntil: "2027-03-31" },
      scope: null, editingId: events[0].id, events,
    });
    expect(events.map(local)).toEqual(["1/5 9-10", "2/5 9-10", "3/5 9-10"]);
    expect(events.map((e) => Boolean(e.countdown))).toEqual([true, false, false]);
    expect(stored()).toHaveLength(3);
  });
});

describe("removeEvent (guest mode)", () => {
  it("deletes one occurrence or the whole series", async () => {
    let events = await add(weekly());
    events = await removeEvent({ editingId: events[0].id, scope: "this", events });
    expect(events).toHaveLength(3);
    events = await removeEvent({ editingId: events[0].id, scope: "all", events });
    expect(events).toHaveLength(0);
    expect(stored()).toHaveLength(0);
  });
});

describe("saveEvent (signed in)", () => {
  function mockServer() {
    let nextId = 100;
    const calls = [];
    vi.stubGlobal("fetch", vi.fn(async (url, opts = {}) => {
      const path = url.replace(/^https?:\/\/[^/]+/, "");
      const body = opts.body ? JSON.parse(opts.body) : null;
      calls.push({ method: opts.method ?? "GET", path, body });
      const withIds = (items) => items.map((e) => ({ id: e.id ?? nextId++, user_id: 1, ...e }));
      const json = Array.isArray(body) ? withIds(body) : { id: 1, user_id: 1, ...body };
      return new Response(JSON.stringify(json), { status: 200 });
    }));
    return calls;
  }

  it("creates a series with one bulk request using snake_case fields", async () => {
    localStorage.setItem("token", "t");
    const calls = mockServer();
    const events = await add(weekly());
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: "POST", path: "/events/bulk" });
    expect(calls[0].body[0]).toHaveProperty("recurring_id");
    expect(calls[0].body[0]).toHaveProperty("repeat_until", "2027-01-25");
    expect(events[0]).toHaveProperty("recurringId"); // converted back to camelCase
  });

  it("replaces a series in one request when the pattern changes", async () => {
    localStorage.setItem("token", "t");
    const events = [0, 7, 14].map((d, i) => ({
      id: i + 1, ...base, start: iso(2027, 1, 4 + d, 10), end: iso(2027, 1, 4 + d, 11),
      repeat: "weekly", repeatUntil: "", recurringId: "abc",
    }));
    const calls = mockServer();
    await saveEvent({ payload: weekly({ repeat: "daily", repeatUntil: "2027-01-05" }), scope: "all", editingId: 1, events });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: "PUT", path: "/events/series/abc" });
    expect(calls[0].body).toHaveLength(2);
  });
});

import React, { useMemo, useState, useEffect } from "react";
import "../styles/components/weeklyCalendarGrid.css";
import "../styles/components/mobile.css";
import EventModal from "./EventModal";
import TodoSidebar from "./Todosidebar";
import MobileDayView from "./MobileDayView";
import CalendarHeader from "./CalendarHeader";
import { RepeatGlyph, ClockGlyph } from "./Glyphs";
import { updateEvent } from "../services/api";
import { saveEvent, removeEvent } from "../services/eventActions";

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const PX_PER_HOUR = 64;
const PX_PER_MIN  = PX_PER_HOUR / 60;

function minutesFromMidnight(date) {
  return date.getHours() * 60 + date.getMinutes();
}

// Assign columns to overlapping events so they sit side-by-side
function layoutEvents(evs) {
  const sorted = [...evs].sort((a, b) => a.startD - b.startD);
  const columns = [];
  const result = [];

  for (const ev of sorted) {
    let placed = false;
    for (let col = 0; col < columns.length; col++) {
      const last = columns[col];
      if (last.endD <= ev.startD) {
        columns[col] = ev;
        result.push({ ...ev, col, totalCols: null });
        placed = true;
        break;
      }
    }
    if (!placed) {
      columns.push(ev);
      result.push({ ...ev, col: columns.length - 1, totalCols: null });
    }
  }

  // Second pass: set totalCols for each event based on max overlapping column
  return result.map((ev) => {
    let maxCol = ev.col;
    for (const other of result) {
      if (other.startD < ev.endD && other.endD > ev.startD) {
        maxCol = Math.max(maxCol, other.col);
      }
    }
    return { ...ev, totalCols: maxCol + 1 };
  });
}



const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function getWeekDates(startDate = new Date()) {
  const date = new Date(startDate);
  const day = date.getDay(); // Sun=0..Sat=6
  const diffToMonday = (day === 0 ? -6 : 1) - day;
  date.setDate(date.getDate() + diffToMonday);
  

  const week = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(date);
    d.setDate(date.getDate() + i);
    week.push(d);
  }
  return week;
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export default function WeeklyCalendarGrid({ view, onToggleView, events, setEvents, username, onLogout }) {
  const [weekStart, setWeekStart] = useState(() => {
    const today = new Date();
    const day = today.getDay();
    const diff = (day === 0 ? -6 : 1) - day;
    today.setDate(today.getDate() + diff);
    today.setHours(0, 0, 0, 0);
    return today;
  });

  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [now, setNow] = useState(() => new Date());
  const [todoOpen, setTodoOpen] = useState(false);
  const [mobileDay, setMobileDay] = useState(() => new Date());
  const scrollRef = React.useRef(null);

  // Scroll to current time on mount
  useEffect(() => {
    if (scrollRef.current) {
      const mins = new Date().getHours() * 60 + new Date().getMinutes();
      const scrollTo = Math.max(0, mins * PX_PER_MIN - 120);
      scrollRef.current.scrollTop = scrollTo;
    }
  }, []);

  // Tick every minute so countdowns stay fresh
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  function prevWeek() {
    setWeekStart((d) => { const n = new Date(d); n.setDate(n.getDate() - 7); return n; });
  }

  function nextWeek() {
    setWeekStart((d) => { const n = new Date(d); n.setDate(n.getDate() + 7); return n; });
  }

  function goToToday() {
    const today = new Date();
    const day = today.getDay();
    const diff = (day === 0 ? -6 : 1) - day;
    today.setDate(today.getDate() + diff);
    today.setHours(0, 0, 0, 0);
    setWeekStart(today);
  }

  const isThisWeek = isSameDay(weekDates[0], (() => {
    const today = new Date();
    const day = today.getDay();
    const diff = (day === 0 ? -6 : 1) - day;
    const mon = new Date(today);
    mon.setDate(today.getDate() + diff);
    return mon;
  })());

  const eventToEdit = editingId ? events.find((e) => e.id === editingId) : null;

  function openAddForDate(date, hour = 9) {
    setEditingId(null);
    setSelectedDate({ date, hour });
    setModalOpen(true);
  }

  function openEdit(ev) {
    setEditingId(ev.id);
    setSelectedDate(new Date(ev.start));
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingId(null);
  }

  // Throws on failure so the modal can show the error and stay open.
  async function handleSave(payload, scope) {
    setEvents(await saveEvent({ payload, scope, editingId, events }));
    closeModal();
  }

  async function handleDelete(scope) {
    if (!editingId) return;
    setEvents(await removeEvent({ editingId, scope, events }));
    closeModal();
  }

  async function toggleCountdown(e, evId) {
    e.stopPropagation();
    const ev = events.find((x) => x.id === evId);
    if (!ev) return;
    try {
      const updated = await updateEvent(evId, { countdown: !ev.countdown });
      setEvents((prev) => prev.map((x) => x.id === evId ? { ...x, ...updated } : x));
    } catch (err) {
      console.error("Failed to update countdown:", err);
    }
  }

  function formatCountdown(start) {
    const diffMs = new Date(start) - now;
    if (diffMs < 0) return null; // past
    const diffMins = Math.floor(diffMs / 60_000);
    if (diffMins < 60) return `in ${diffMins}m`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `in ${diffHours}h`;
    const diffDays = Math.floor(diffHours / 24);
    return `in ${diffDays}d`;
  }

  function formatTime(d) {
    return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }

  const weekTitle = (() => {
    const a = weekDates[0];
    const b = weekDates[6];
    const mon = (d) => d.toLocaleDateString("en-GB", { month: "short" });
    return a.getMonth() === b.getMonth()
      ? `${a.getDate()}\u2013${b.getDate()} ${mon(b)}`
      : `${a.getDate()} ${mon(a)} \u2013 ${b.getDate()} ${mon(b)}`;
  })();

  const initialStart = useMemo(() => {
    const d = new Date(selectedDate.date || selectedDate);
    d.setHours(selectedDate.hour ?? 9, 0, 0, 0);
    return d;
  }, [selectedDate]);

  const initialEnd = useMemo(() => {
    const d = new Date(selectedDate.date || selectedDate);
    d.setHours((selectedDate.hour ?? 9) + 1, 0, 0, 0);
    return d;
  }, [selectedDate]);

  return (
    <div className="cal-page week">
      <EventModal
        open={modalOpen}
        mode={editingId ? "edit" : "add"}
        initialStart={initialStart}
        initialEnd={initialEnd}
        eventToEdit={eventToEdit}
        onClose={closeModal}
        onSave={handleSave}
        onDelete={handleDelete}
      />

      <CalendarHeader
        view={view}
        onToggleView={onToggleView}
        title={weekTitle}
        periodLabel="week"
        onPrev={prevWeek}
        onNext={nextWeek}
        onToday={goToToday}
        isCurrent={isThisWeek}
        events={events}
        now={now}
        username={username}
        onAdd={() => openAddForDate(window.innerWidth <= 768 ? mobileDay : new Date())}
        onOpenTasks={() => setTodoOpen(true)}
        onLogout={onLogout}
      />

      <TodoSidebar open={todoOpen} onClose={() => setTodoOpen(false)} />

      {/* ── Mobile single-day view (hidden on desktop via CSS) ── */}
      <MobileDayView
        events={events}
        selectedDay={mobileDay}
        onSelectDay={setMobileDay}
        onOpenAdd={openAddForDate}
        onOpenEdit={openEdit}
        onToggleCountdown={toggleCountdown}
      />

      <section className="week__card">
        {/* ── Day header row ── */}
        <div className="tg__header">
          <div className="tg__gutter-corner" />
          {DAYS.map((label, i) => {
            const d = weekDates[i];
            const isToday = isSameDay(d, new Date());
            return (
              <div key={label} className={`tg__head-cell${isToday ? " tg__head-cell--today" : ""}`}>
                <span className="tg__dow">{label}</span>
                <span className={`tg__date${isToday ? " tg__date--today" : ""}`}>{d.getDate()}</span>
                {isToday && <span className="sr-only">(today)</span>}
              </div>
            );
          })}
        </div>

        {/* ── Scrollable time grid ── */}
        <div className="tg__scroll" ref={scrollRef}>
          <div className="tg__body">

            {/* Hour gutter */}
            <div className="tg__gutter">
              {HOURS.map((h) => (
                <div key={h} className="tg__gutter-cell">
                  {h !== 0 && (
                    <span className="tg__hour-label">
                      {String(h).padStart(2, "0")}:00
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Day columns */}
            {DAYS.map((label, i) => {
              const dayDate = weekDates[i];
              const isToday = isSameDay(dayDate, new Date());
              const rawEvents = events
                .map((ev) => ({ ...ev, startD: new Date(ev.start), endD: new Date(ev.end) }))
                .filter((ev) => isSameDay(ev.startD, dayDate));
              const laid = layoutEvents(rawEvents);
              const conflictIds = (() => {
                const ids = new Set();
                for (let a = 0; a < laid.length; a++)
                  for (let b = a + 1; b < laid.length; b++)
                    if (laid[a].startD < laid[b].endD && laid[b].startD < laid[a].endD) {
                      ids.add(laid[a].id); ids.add(laid[b].id);
                    }
                return ids;
              })();

              // Now indicator
              const nowMins = minutesFromMidnight(now);

              return (
                <div
                  key={label}
                  className={`tg__col${isToday ? " tg__col--today" : ""}`}
                  onClick={(e) => {
                    // Calculate hour from click position
                    const rect = e.currentTarget.getBoundingClientRect();
                    // rect.top already moves with the scroll container, so no scrollTop correction is needed
                    const y = e.clientY - rect.top;
                    const hour = Math.floor(y / PX_PER_HOUR);
                    openAddForDate(dayDate, Math.min(23, Math.max(0, hour)));
                  }}
                >
                  {/* Hour lines */}
                  {HOURS.map((h) => (
                    <div key={h} className="tg__hour-line" style={{ top: h * PX_PER_HOUR }} />
                  ))}

                  {/* Now indicator */}
                  {isToday && (
                    <div className="tg__now" style={{ top: nowMins * PX_PER_MIN }}>
                      <div className="tg__now-dot" />
                      <div className="tg__now-line" />
                    </div>
                  )}

                  {/* Events */}
                  {laid.map((ev) => {
                    const startMins = minutesFromMidnight(ev.startD);
                    const endMins   = minutesFromMidnight(ev.endD);
                    const duration  = Math.max(endMins - startMins, 15);
                    const top       = startMins * PX_PER_MIN;
                    const height    = duration * PX_PER_MIN;
                    const width     = `calc((100% - 4px) / ${ev.totalCols})`;
                    const left      = `calc(${ev.col} * (100% - 4px) / ${ev.totalCols} + 2px)`;
                    const isConflict = conflictIds.has(ev.id);
                    const countdown  = ev.countdown ? formatCountdown(ev.start) : null;
                    // How many 15px text lines fit in the block
                    const lines      = Math.floor((height - 9) / 15);

                    return (
                      <div
                        key={ev.id}
                        className={`tg__event event--${ev.category}${isConflict ? " event--conflict" : ""}`}
                        style={{ top, height, width, left }}
                        title={isConflict ? `${ev.title} clashes with another event` : ev.title}
                        role="button"
                        tabIndex={0}
                        onClick={(e) => { e.stopPropagation(); openEdit(ev); }}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") openEdit(ev); }}
                      >
                        <div className="tg__event-title">
                          {ev.recurringId && <RepeatGlyph />}
                          <span className="tg__event-name">{ev.title}</span>
                        </div>
                        {lines >= 2 && (
                          <div className="tg__event-time">
                            {formatTime(ev.startD)}&ndash;{formatTime(ev.endD)}
                          </div>
                        )}
                        {lines >= 3 && countdown && (
                          <span className="event__countdown">{countdown}</span>
                        )}
                        {lines >= (countdown ? 4 : 3) && ev.location && (
                          <div className="tg__event-time">{ev.location}</div>
                        )}
                        {isConflict && lines >= 5 && <span className="tg__clash">Clash</span>}
                        <button
                          className={`event__bell${ev.countdown ? " event__bell--on" : ""}`}
                          type="button"
                          onClick={(e) => toggleCountdown(e, ev.id)}
                          aria-pressed={Boolean(ev.countdown)}
                          aria-label={ev.countdown ? `Stop counting down to ${ev.title}` : `Count down to ${ev.title}`}
                          title={ev.countdown ? "Stop countdown" : "Count down to this"}
                        ><ClockGlyph /></button>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
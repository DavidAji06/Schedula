import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import "../styles/components/monthlyCalendarGrid.css";
import "../styles/components/mobile.css";
import EventModal from "./EventModal";
import TodoSidebar from "./Todosidebar";
import CalendarHeader from "./CalendarHeader";
import { RepeatGlyph } from "./Glyphs";
import { saveEvent, removeEvent } from "../services/eventActions";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function startOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function endOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}
function mondayIndex(jsDay) {
  return (jsDay + 6) % 7;
}
function buildMonthGrid(currentMonth) {
  const first = startOfMonth(currentMonth);
  const last = endOfMonth(currentMonth);
  const firstPad = mondayIndex(first.getDay());
  const totalDays = last.getDate();

  const cells = [];
  for (let i = 0; i < 42; i++) {
    const dayNum = i - firstPad + 1;
    const date = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), dayNum);
    const inMonth = dayNum >= 1 && dayNum <= totalDays;
    cells.push({ date, inMonth });
  }
  return cells;
}
function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export default function MonthlyCalendarGrid({ view, onToggleView, events, setEvents, username, onLogout }) {
  const [monthCursor, setMonthCursor] = useState(() => new Date());
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [todoOpen, setTodoOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  // Tick every minute so the next-up board stays current
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const cells = useMemo(() => buildMonthGrid(monthCursor), [monthCursor]);
  const eventToEdit = editingId ? events.find((e) => e.id === editingId) : null;

  function openAddForDate(date) {
    setEditingId(null);
    setSelectedDate(date);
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

  function prevMonth() {
    setMonthCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  }

  function nextMonth() {
    setMonthCursor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  }

  function thisMonth() {
    setMonthCursor(new Date());
  }

  function eventsOnDay(dayDate) {
    return events
      .map((ev) => ({ ...ev, startD: new Date(ev.start) }))
      .filter((ev) => isSameDay(ev.startD, dayDate))
      .sort((a, b) => a.startD - b.startD);
  }

  const monthLabel = monthCursor.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const today = now;
  const isThisMonth = monthCursor.getFullYear() === today.getFullYear() && monthCursor.getMonth() === today.getMonth();

  const initialStart = useMemo(() => {
    const d = new Date(selectedDate);
    d.setHours(9, 0, 0, 0);
    return d;
  }, [selectedDate]);

  const initialEnd = useMemo(() => {
    const d = new Date(selectedDate);
    d.setHours(10, 0, 0, 0);
    return d;
  }, [selectedDate]);

  return (
    <div className="cal-page month">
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
        title={monthLabel}
        periodLabel="month"
        onPrev={prevMonth}
        onNext={nextMonth}
        onToday={thisMonth}
        isCurrent={isThisMonth}
        events={events}
        now={now}
        username={username}
        onAdd={() => openAddForDate(new Date())}
        onOpenTasks={() => setTodoOpen(true)}
        onLogout={onLogout}
      />

      <section className="month__card">
        <div className="monthGrid monthGrid--head">
          {DOW.map((d) => (
            <div key={d} className="monthCell monthCell--head">{d}</div>
          ))}
        </div>

        <div className="monthGrid monthGrid--body">
          {cells.map(({ date, inMonth }, idx) => {
            const dayEvents = eventsOnDay(date);
            const isToday = isSameDay(date, today);

            return (
              <div
                key={idx}
                className={[
                  "monthCell",
                  "monthCell--day",
                  inMonth ? "" : "monthCell--dim",
                  isToday ? "monthCell--today" : "",
                ].join(" ")}
                onDoubleClick={() => openAddForDate(date)}
                title="Double-click to add an event"
              >
                <div className="monthCell__top">
                  <span className="monthCell__num">{date.getDate()}</span>
                  {isToday && <span className="sr-only">(today)</span>}
                  <button
                    className="monthCell__add"
                    type="button"
                    aria-label={`Add event on ${date.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`}
                    onClick={() => openAddForDate(date)}
                  >+</button>
                </div>

                <div className="monthCell__events">
                  {dayEvents.slice(0, 3).map((ev) => (
                    <div
                      key={ev.id}
                      className="monthChip"
                      role="button"
                      tabIndex={0}
                      onClick={() => openEdit(ev)}
                      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && openEdit(ev)}
                    >
                      <span className={`swatch swatch--${ev.category}`} />
                      <span className="monthChip__time">{new Date(ev.start).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
                      <span className="monthChip__title">{ev.title}</span>
                      {ev.recurringId && <RepeatGlyph size={9} />}
                    </div>
                  ))}
                  {dayEvents.length > 3 && <div className="monthMore">{dayEvents.length - 3} more</div>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {createPortal(
        <TodoSidebar open={todoOpen} onClose={() => setTodoOpen(false)} />,
        document.body
      )}
    </div>
  );
}

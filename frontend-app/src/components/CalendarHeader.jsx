import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "../styles/components/calendarHeader.css";
import { NextUp } from "./SplitFlap.jsx";
import { isGuest } from "../services/api";

/**
 * Header shared by the week and month views: wordmark, live "Next up" board,
 * the period title with prev/next, view switch, tasks, add event and account.
 * Also owns the mobile menu sheet and the sign-out confirmation.
 */
export default function CalendarHeader({
  view,
  onToggleView,
  title,
  periodLabel,
  onPrev,
  onNext,
  onToday,
  isCurrent,
  events,
  now,
  username,
  onAdd,
  onOpenTasks,
  onLogout,
}) {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const guest = isGuest();

  function confirmLogout() {
    setConfirmOpen(false);
    setMenuOpen(false);
    onLogout();
    navigate("/");
  }

  const otherView = view === "week" ? "month" : "week";

  return (
    <>
      <div className="cal-bar">
        <Link to="/" className="wordmark cal-bar__mark">Schedula</Link>
        <NextUp events={events} now={now} />
        <div className="cal-bar__account">
          {guest ? (
            <>
              <span className="cal-bar__who">Not signed in</span>
              <Link to="/auth" className="btn btn--quiet">Sign in</Link>
            </>
          ) : (
            <>
              {username && <span className="cal-bar__who">Signed in as {username}</span>}
              <button className="btn btn--quiet" type="button" onClick={() => setConfirmOpen(true)}>Sign out</button>
            </>
          )}
        </div>
        <button className="btn cal-bar__menu" type="button" onClick={() => setMenuOpen(true)} aria-haspopup="dialog">
          Menu
        </button>
      </div>

      <header className={`cal-head cal-head--${view}`}>
        <div className="cal-head__title-row">
          <h1 className="cal-head__title">
            <span className="sr-only">{view === "week" ? "Weekly timetable, " : "Monthly timetable, "}</span>
            {title}
          </h1>
          <div className="cal-head__nav">
            <button className="cal-head__step" type="button" onClick={onPrev} aria-label={`Previous ${periodLabel}`}>&lsaquo;</button>
            <button className="cal-head__step" type="button" onClick={onNext} aria-label={`Next ${periodLabel}`}>&rsaquo;</button>
            {!isCurrent && (
              <button className="btn btn--quiet cal-head__today" type="button" onClick={onToday}>
                Back to this {periodLabel}
              </button>
            )}
          </div>
        </div>

        <div className="cal-head__actions">
          <div className="seg" role="group" aria-label="Calendar view">
            <button
              type="button"
              className={`seg__btn${view === "week" ? " seg__btn--on" : ""}`}
              aria-pressed={view === "week"}
              onClick={view === "week" ? undefined : onToggleView}
            >Week</button>
            <button
              type="button"
              className={`seg__btn${view === "month" ? " seg__btn--on" : ""}`}
              aria-pressed={view === "month"}
              onClick={view === "month" ? undefined : onToggleView}
            >Month</button>
          </div>
          <button className="btn" type="button" onClick={onOpenTasks}>Tasks</button>
          <button className="btn btn--primary" type="button" onClick={onAdd}>Add event</button>
        </div>
      </header>

      {/* Floating add button (phones only) */}
      <button className="fab-add" type="button" aria-label="Add event" onClick={onAdd}>+</button>

      {menuOpen && (
        <>
          <div className="sheet-overlay" onClick={() => setMenuOpen(false)} />
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Menu">
            <div className="sheet__handle" />
            <button className="sheet__item" type="button" onClick={() => { setMenuOpen(false); onToggleView(); }}>
              Switch to {otherView} view
            </button>
            <button className="sheet__item" type="button" onClick={() => { setMenuOpen(false); onOpenTasks(); }}>
              Tasks
            </button>
            <button className="sheet__item" type="button" onClick={() => { setMenuOpen(false); navigate("/"); }}>
              Schedula home
            </button>
            {guest ? (
              <button className="sheet__item" type="button" onClick={() => { setMenuOpen(false); navigate("/auth"); }}>
                Sign in
              </button>
            ) : (
              <button className="sheet__item sheet__item--danger" type="button" onClick={() => { setMenuOpen(false); setConfirmOpen(true); }}>
                Sign out
              </button>
            )}
          </div>
        </>
      )}

      {confirmOpen && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="signout-title" onMouseDown={() => setConfirmOpen(false)}>
          <div className="modal__panel modal__panel--narrow" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal__header">
              <h2 className="modal__title" id="signout-title">Sign out?</h2>
              <button className="modal__close" type="button" aria-label="Close" onClick={() => setConfirmOpen(false)}>&times;</button>
            </div>
            <div className="form">
              <p className="modal__text">You&rsquo;ll need to sign in again to see your timetable.</p>
              <div className="form__actions">
                <button className="btn" type="button" onClick={() => setConfirmOpen(false)}>Stay signed in</button>
                <button className="btn btn--primary" type="button" onClick={confirmLogout}>Sign out</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

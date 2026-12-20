import { useEffect, useState } from "react";
import "../styles/components/splitFlap.css";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:";

function prefersReducedMotion() {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function fit(text, length) {
  const upper = String(text ?? "").toUpperCase();
  if (!length) return upper;
  return upper.length > length ? upper.slice(0, length) : upper.padEnd(length, " ");
}

/**
 * A row of split-flap characters. When the text changes, each cell flicks
 * through a few letters and settles left to right, like a departures board.
 */
export function FlapText({ text, length, delay = 0, tone, className = "" }) {
  const target = fit(text, length);
  const reduced = prefersReducedMotion();
  // null = show the target as-is; a string = mid-flip frame
  const [anim, setAnim] = useState(() => (reduced ? null : " ".repeat(target.length)));
  const [prevTarget, setPrevTarget] = useState(target);

  // New text: blank the cells straight away so the old text never flashes
  if (target !== prevTarget) {
    setPrevTarget(target);
    setAnim(reduced ? null : " ".repeat(target.length));
  }

  useEffect(() => {
    if (reduced) return undefined;
    const settleAt = (i) => 5 + i + Math.floor(delay / 40);
    const last = settleAt(target.length);
    let frame = 0;
    const id = setInterval(() => {
      frame += 1;
      if (frame > last) {
        setAnim(null);
        clearInterval(id);
        return;
      }
      setAnim(
        target.split("").map((ch, i) => {
          if (frame >= settleAt(i) || ch === " ") return frame >= settleAt(i) ? ch : " ";
          return ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
        }).join(""),
      );
    }, 40);
    return () => clearInterval(id);
  }, [target, delay, reduced]);

  const shown = anim ?? target;

  return (
    <span className={`flap ${tone ? `flap--${tone}` : ""} ${className}`}>
      <span className="sr-only">{text}</span>
      {shown.split("").map((ch, i) => (
        <span key={i} className="flap__cell" aria-hidden="true">{ch === " " ? "\u00a0" : ch}</span>
      ))}
    </span>
  );
}

function minutesUntil(date, now) {
  return Math.round((date - now) / 60_000);
}

function formatStartsIn(date, now = new Date()) {
  const mins = minutesUntil(date, now);
  if (mins <= 0) return "Now";
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hr`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day" : `${days} days`;
}

function formatClock(d) {
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Compact board for the calendar header: shows the next event that hasn't
 * started yet, and how long until it does.
 */
export function NextUp({ events, now }) {
  const next = events
    .map((ev) => ({ ...ev, startD: new Date(ev.start) }))
    .filter((ev) => ev.startD > now)
    .sort((a, b) => a.startD - b.startD)[0];

  if (!next) {
    return (
      <div className="nextup nextup--empty">
        <span className="nextup__label">Next up</span>
        <FlapText text="Nothing scheduled" length={17} />
      </div>
    );
  }

  const sameDay = next.startD.toDateString() === now.toDateString();
  const when = sameDay
    ? formatClock(next.startD)
    : next.startD.toLocaleDateString("en-GB", { weekday: "short" });

  return (
    <div className="nextup" title={`${next.title}${next.location ? `, ${next.location}` : ""}`}>
      <span className="nextup__label">Next up</span>
      <span className={`swatch swatch--${next.category}`} />
      <FlapText text={when} length={5} />
      <FlapText text={next.title} length={16} delay={80} className="nextup__title" />
      <FlapText text={formatStartsIn(next.startD, now)} length={7} delay={160} tone="signal" />
    </div>
  );
}

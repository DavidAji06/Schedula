import "../styles/pages/landing.css";
import { Link, useNavigate } from "react-router-dom";
import { FlapText } from "../components/SplitFlap.jsx";

// Demo rows for the hero board. Static on purpose: this is what a Tuesday looks like.
const DEPARTURES = [
  { time: "10:00", title: "COMP22111 Lecture", where: "Kilburn LT1", due: "12 min", category: "lecture" },
  { time: "13:00", title: "Databases lab", where: "Tootill 1", due: "3 hr", category: "lecture" },
  { time: "17:30", title: "Football training", where: "The Firs", due: "7 hr", category: "society" },
  { time: "19:00", title: "Dinner with Sam", where: "Fallowfield", due: "9 hr", category: "personal" },
  { time: "23:59", title: "AI coursework due", where: "Blackboard", due: "13 hr", category: "assignment" },
];

const FEATURES = [
  {
    title: "Add it how you\u2019d say it",
    body: "Type \u201cgym Tuesdays and Thursdays at 6pm\u201d and Schedula fills in the event for you.",
  },
  {
    title: "Set lectures once",
    body: "Weekly events repeat for the whole term. Change one session or the whole series.",
  },
  {
    title: "See clashes early",
    body: "Overlapping events are hatched on the grid, so a double booking is hard to miss.",
  },
  {
    title: "Count down to what matters",
    body: "Turn on a countdown for an exam or a deadline and it ticks down on the event itself.",
  },
  {
    title: "Tasks beside your week",
    body: "Keep a to-do list with priorities and due dates in a drawer next to the calendar.",
  },
  {
    title: "Week, month or phone",
    body: "Plan in a week grid, zoom out to the month, or swipe between days on your phone.",
  },
];

export default function Landing() {
  const navigate = useNavigate();

  return (
    <div className="landing">
      <header className="ln__nav">
        <Link to="/" className="wordmark">Schedula</Link>
        <nav className="ln__nav-links" aria-label="Main">
          <a href="#features">What it does</a>
          <Link to="/auth">Sign in</Link>
          <button className="btn btn--primary" type="button" onClick={() => navigate("/app")}>
            Start planning
          </button>
        </nav>
      </header>

      <main>
        <section className="ln__hero">
          <div className="ln__intro">
            <h1 className="ln__headline">Know what&rsquo;s next.</h1>
            <div className="ln__intro-side">
              <p className="ln__sub">
                Schedula is a timetable for university life. Lectures, labs, deadlines and
                the rest of your week, on one board that tells you what&rsquo;s coming.
              </p>
              <div className="ln__actions">
                <button className="btn btn--primary ln__cta" type="button" onClick={() => navigate("/app")}>
                  Start planning
                </button>
                <Link to="/auth" className="ln__link">Sign in to save across devices</Link>
              </div>
              <p className="ln__note">No account needed to try it. Your plans stay in this browser until you sign in.</p>
            </div>
          </div>

          <div className="ln__board" role="table" aria-label="Example: today's timetable">
            <div className="ln__board-top" role="row">
              <span role="columnheader">Time</span>
              <span role="columnheader">Event</span>
              <span role="columnheader" className="ln__col-where">Where</span>
              <span role="columnheader" className="ln__col-due">Starts in</span>
            </div>
            {DEPARTURES.map((row, i) => (
              <div className="ln__board-row" role="row" key={row.title}>
                <span role="cell" className="ln__board-time">
                  <span className={`swatch swatch--${row.category}`} />
                  <FlapText text={row.time} length={5} delay={i * 120} />
                </span>
                <span role="cell"><FlapText text={row.title} length={18} delay={i * 120 + 60} /></span>
                <span role="cell" className="ln__col-where"><FlapText text={row.where} length={11} delay={i * 120 + 120} /></span>
                <span role="cell" className="ln__col-due">
                  <FlapText text={row.due} length={6} delay={i * 120 + 180} tone={i === 0 ? "signal" : undefined} />
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="ln__features" id="features" aria-labelledby="features-title">
          <h2 className="ln__h2" id="features-title">What it does</h2>
          <dl className="ln__list">
            {FEATURES.map((f) => (
              <div className="ln__item" key={f.title}>
                <dt className="ln__item-title">{f.title}</dt>
                <dd className="ln__item-body">{f.body}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="ln__close">
          <p className="ln__close-line">Put this week&rsquo;s lectures in once. The rest of term fills itself.</p>
          <button className="btn btn--primary ln__cta" type="button" onClick={() => navigate("/app")}>
            Start planning
          </button>
        </section>
      </main>

      <footer className="ln__footer">
        <span className="wordmark">Schedula</span>
        <div className="ln__footer-links">
          <a href="https://www.linkedin.com/in/david-ajidagba/" target="_blank" rel="noopener noreferrer">LinkedIn</a>
          <a href="https://github.com/DavidAji06" target="_blank" rel="noopener noreferrer">GitHub</a>
        </div>
        <span className="ln__footer-copy">&copy; 2026 Schedula</span>
      </footer>
    </div>
  );
}

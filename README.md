# Schedula

A full-stack AI-powered timetable app built for students. Schedule lectures, track deadlines, manage your week — with natural language event creation powered by Google Gemini.

**Live demo:** [schedula-xi.vercel.app](https://schedula-xi.vercel.app)

> **Demo status:** the backend is not currently hosted, so the live site runs in **guest mode only**.
> Click **"Start without saving"** to try it: events and tasks are stored in your browser.
> Sign-in, sign-up and AI event parsing need the backend: [run it locally](#running-locally) to try those.

---

## Features

- **AI event creation**: describe an event in plain English ("Gym every Tuesday at 6pm for 1 hour") and Gemini parses it into a structured event automatically
- **Weekly & monthly views**: a precise time-grid week view and a full monthly overview
- **Recurring events**: set daily, weekly, or monthly repeating events with an optional end date; edit or delete one occurrence or the whole series
- **Conflict detection**: overlapping events are flagged with a visual warning in real time
- **Integrated to-do list**: a slide-out task panel with priority levels (high/medium/low) and due dates
- **Colour-coded categories**: lectures, assignments, societies, and personal events each with distinct colours
- **Countdown timers**: toggle a countdown on any upcoming event
- **Mobile responsive**: single-day swipeable view on mobile with a date strip, swipe gestures, floating add button, and hamburger navigation
- **JWT authentication**: sign-up, sign-in, and automatic redirect to sign-in when a session expires
- **Guest mode**: use the app without an account; data is kept in the browser's local storage

---

## Tech Stack

**Frontend**
- React + Vite
- React Router
- CSS custom properties (design tokens), DM Sans, glassmorphic UI

**Backend**
- FastAPI (Python)
- SQLAlchemy ORM
- PostgreSQL via Supabase
- JWT authentication (python-jose, passlib/bcrypt)
- Google Gemini API (natural language event parsing)
- httpx for async HTTP

**Deployment**
- Frontend → Vercel
- Backend → Render (not currently running; see demo status above)

---

## Running Locally

### Prerequisites
- Python 3.11+
- Node.js 20.19+ (or 22.12+)
- A PostgreSQL database (e.g. a free [Supabase](https://supabase.com) project, or Postgres installed locally)
- A Google Gemini API key (free at [aistudio.google.com](https://aistudio.google.com)); only needed for AI event parsing

### Backend

```bash
cd backend
python -m venv venv
source venv/Scripts/activate  # Windows Git Bash (macOS/Linux: source venv/bin/activate)
pip install -r requirements.txt
```

Create a `.env` file in `backend/`:

```
DATABASE_URL=postgresql://...
SECRET_KEY=your_secret_key
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=480
GEMINI_API_KEY=your_gemini_key
```

Start the server. On startup it runs the database migrations (in `backend/migrations/`), which create the tables on a new database and add any missing columns to one made by an older version:

```bash
uvicorn app.main:app --reload
```

The API runs at `http://127.0.0.1:8000`, with interactive docs at `http://127.0.0.1:8000/docs`.

### Frontend

```bash
cd frontend-app
npm install
npm run dev
```

Then open `http://localhost:5173`. The frontend talks to `http://127.0.0.1:8000` by default; to point it elsewhere, create a `.env` file in `frontend-app/`:

```
VITE_API_URL=http://127.0.0.1:8000
```

---

### Tests

```bash
# from the repo root
(cd backend && pip install -r requirements-dev.txt && python -m pytest)   # API tests on a throwaway SQLite DB
(cd frontend-app && npm test)                                             # Vitest
```

GitHub Actions runs both, plus lint and the production build, on every push to `main` and every pull request.

### Database migrations

The schema is managed with Alembic. To manage migrations yourself instead of at startup, set `RUN_MIGRATIONS=0` and run them as a deploy step:

```bash
cd backend
alembic upgrade head
```

After changing a model, add a new migration file under `backend/migrations/versions/`.

---

## Project Structure

```
Schedula/
├── backend/
│   ├── app/
│   │   ├── models/        # SQLAlchemy models (User, Event, Task)
│   │   ├── routers/       # FastAPI routers (auth, events, tasks, ai)
│   │   ├── schemas/       # Pydantic schemas
│   │   ├── auth.py        # JWT logic
│   │   ├── database.py    # DB connection
│   │   ├── deps.py        # Current-user dependency
│   │   ├── migrate.py     # Runs the Alembic migrations
│   │   └── main.py        # App entry point
│   ├── migrations/        # Alembic migrations
│   ├── tests/             # pytest API tests
│   ├── requirements.txt
│   └── requirements-dev.txt
└── frontend-app/
    └── src/
        ├── components/    # EventModal, WeeklyCalendarGrid, MonthlyCalendarGrid, TodoSidebar, MobileDayView
        ├── pages/         # Landing, Auth
        ├── services/      # api.js (API client + guest-mode local storage), eventActions.js (save/delete incl. recurring series)
        └── styles/        # CSS per component + mobile.css
```

---

## Author

David Ajidagba — [LinkedIn](https://www.linkedin.com/in/david-ajidagba/) · [GitHub](https://github.com/DavidAji06)

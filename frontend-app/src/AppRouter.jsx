import { useState, useEffect } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import Auth from "./pages/Auth.jsx";
import Landing from "./pages/Landing.jsx";
import WeeklyCalendarGrid from "./components/WeeklyCalendarGrid.jsx";
import MonthlyCalendarGrid from "./components/MonthlyCalendarGrid.jsx";
import { fetchEvents, fetchCurrentUser, isGuest, AUTH_EXPIRED_EVENT } from "./services/api.js";

export default function AppRouter() {
  const navigate = useNavigate();
  const [username, setUsername] = useState(
    () => localStorage.getItem("username") || ""
  );
  const [events, setEvents] = useState([]);
  const [view, setView] = useState("week");

  // Initial load: events (from the API, or this browser for guests) and the real username
  useEffect(() => {
    fetchEvents().then(setEvents).catch(() => {});
    if (!isGuest()) {
      fetchCurrentUser()
        .then((u) => { setUsername(u.username); localStorage.setItem("username", u.username); })
        .catch(() => {});
    }
  }, []);

  // Token rejected by the server (expired/invalid): sign out and send the user to sign in
  useEffect(() => {
    function onExpired() {
      localStorage.removeItem("username");
      setUsername("");
      fetchEvents().then(setEvents).catch(() => setEvents([])); // now guest data
      navigate("/auth", { replace: true });
    }
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, [navigate]);

  function handleLogin(name) {
    setUsername(name);
    localStorage.setItem("username", name);
    fetchEvents().then(setEvents).catch(() => {});
  }

  function handleLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("username");
    setUsername("");
    fetchEvents().then(setEvents).catch(() => setEvents([])); // now guest data
  }

  function toggleView() {
    setView((v) => (v === "week" ? "month" : "week"));
  }

  const calendarProps = {
    view,
    onToggleView: toggleView,
    events,
    setEvents,
    username,
    onLogout: handleLogout,
  };

  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/auth" element={<Auth onLogin={handleLogin} />} />
      <Route
        path="/app"
        element={
          view === "week"
            ? <WeeklyCalendarGrid {...calendarProps} />
            : <MonthlyCalendarGrid {...calendarProps} />
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
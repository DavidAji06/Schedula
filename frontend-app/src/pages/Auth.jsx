import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import "../styles/pages/auth.css";
import { registerUser, loginUser, fetchCurrentUser } from "../services/api";
import { FlapText } from "../components/SplitFlap.jsx";

export default function Auth({ onLogin }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState("signin");
  const [form, setForm] = useState({ username: "", email: "", password: "", confirmPassword: "" });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    if (errors[name]) setErrors((err) => ({ ...err, [name]: null }));
  }

  function validate() {
    const errs = {};
    if (mode === "signup" && !form.username.trim()) errs.username = "Choose a username.";
    if (!form.email.trim()) errs.email = "Enter your email address.";
    else if (!/\S+@\S+\.\S+/.test(form.email)) errs.email = "That doesn\u2019t look like an email address.";
    if (!form.password) errs.password = "Enter your password.";
    else if (mode === "signup" && form.password.length < 8) errs.password = "Use at least 8 characters.";
    if (mode === "signup" && form.password !== form.confirmPassword) {
      errs.confirmPassword = "These passwords don\u2019t match.";
    }
    return errs;
  }

  function handleSubmit(e) {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }

    setLoading(true);

    const run = async () => {
      try {
        if (mode === "signup") {
          await registerUser(form.username, form.email, form.password);
        }
        const data = await loginUser(form.email, form.password);
        localStorage.setItem("token", data.access_token);
        let name = form.username.trim();
        try {
          name = (await fetchCurrentUser()).username;
        } catch {
          name = name || form.email.split("@")[0];
        }
        onLogin(name);
        navigate("/app");
      } catch (err) {
        setErrors({ form: err.message });
      } finally {
        setLoading(false);
      }
    };

    run();
  }

  function switchMode(next) {
    setMode(next);
    setErrors({});
    setForm({ username: "", email: "", password: "", confirmPassword: "" });
    setShowPassword(false);
  }

  const isSignIn = mode === "signin";
  const isSignUp = mode === "signup";

  const today = new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

  return (
    <div className="auth">
      <aside className="auth__board">
        <Link to="/" className="wordmark auth__mark">Schedula</Link>
        <div className="auth__board-body">
          <FlapText text={today} length={10} className="auth__date" />
          <p className="auth__board-line">
            {isSignIn
              ? "Sign in to see what\u2019s next, on any device."
              : "Make an account and your timetable follows you to any device."}
          </p>
        </div>
        <Link to="/" className="auth__back">Back to the home page</Link>
      </aside>

      <main className="auth__main">
        <div className="auth__panel" key={mode}>
          <div className="auth__tabs" role="tablist" aria-label="Sign in or create an account">
            <button type="button" role="tab" aria-selected={isSignIn} className={`auth__tab${isSignIn ? " auth__tab--active" : ""}`} onClick={() => switchMode("signin")}>Sign in</button>
            <button type="button" role="tab" aria-selected={isSignUp} className={`auth__tab${isSignUp ? " auth__tab--active" : ""}`} onClick={() => switchMode("signup")}>Create account</button>
          </div>

          <h1 className="auth__title">
            {isSignIn ? "Welcome back" : "Create an account"}
          </h1>
          <p className="auth__sub">
            {isSignIn ? "Use the email you signed up with." : "It takes a minute. Your timetable is saved to your account."}
          </p>

          <form className="auth__form" onSubmit={handleSubmit} noValidate>
            {isSignUp && (
              <div className={`field${errors.username ? " field--error" : ""}`}>
                <label className="field__label" htmlFor="auth-username">Username</label>
                <input id="auth-username" className="field__input" type="text" name="username" value={form.username} onChange={handleChange} autoComplete="username" autoFocus aria-invalid={Boolean(errors.username)} />
                {errors.username && <span className="auth__error">{errors.username}</span>}
              </div>
            )}

            <div className={`field${errors.email ? " field--error" : ""}`}>
              <label className="field__label" htmlFor="auth-email">Email</label>
              <input id="auth-email" className="field__input" type="email" name="email" value={form.email} onChange={handleChange} placeholder="name@university.ac.uk" autoComplete="email" autoFocus={!isSignUp} aria-invalid={Boolean(errors.email)} />
              {errors.email && <span className="auth__error">{errors.email}</span>}
            </div>

            <div className={`field${errors.password ? " field--error" : ""}`}>
              <div className="auth__label-row">
                <label className="field__label" htmlFor="auth-password">Password</label>
                {isSignIn && (
                  <button
                    type="button"
                    className="auth__text-btn"
                    onClick={() => setErrors({ form: "Password reset isn't available yet. If you're running Schedula locally, you can create a new account." })}
                  >
                    Forgot your password?
                  </button>
                )}
              </div>
              <div className="auth__input-wrap">
                <input id="auth-password" className="field__input" type={showPassword ? "text" : "password"} name="password" value={form.password} onChange={handleChange} placeholder={isSignUp ? "At least 8 characters" : ""} autoComplete={isSignUp ? "new-password" : "current-password"} aria-invalid={Boolean(errors.password)} />
                <button type="button" className="auth__text-btn auth__show" onClick={() => setShowPassword((v) => !v)} aria-pressed={showPassword}>
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              {errors.password && <span className="auth__error">{errors.password}</span>}
            </div>

            {isSignUp && (
              <div className={`field${errors.confirmPassword ? " field--error" : ""}`}>
                <label className="field__label" htmlFor="auth-confirm">Confirm password</label>
                <input id="auth-confirm" className="field__input" type={showPassword ? "text" : "password"} name="confirmPassword" value={form.confirmPassword} onChange={handleChange} autoComplete="new-password" aria-invalid={Boolean(errors.confirmPassword)} />
                {errors.confirmPassword && <span className="auth__error">{errors.confirmPassword}</span>}
              </div>
            )}

            {errors.form && <div className="form__error" role="alert">{errors.form}</div>}

            <button className="btn btn--primary auth__submit" type="submit" disabled={loading}>
              {loading ? (isSignIn ? "Signing in\u2026" : "Creating your account\u2026") : (isSignIn ? "Sign in" : "Create account")}
            </button>
          </form>

          <p className="auth__switch-text">
            {isSignIn ? "New to Schedula? " : "Already have an account? "}
            <button type="button" className="auth__text-btn auth__switch" onClick={() => switchMode(isSignIn ? "signup" : "signin")}>
              {isSignIn ? "Create an account" : "Sign in"}
            </button>
          </p>
          <p className="auth__guest">
            Or <Link to="/app">use Schedula without an account</Link>. Your plans stay in this browser.
          </p>
        </div>
      </main>
    </div>
  );
}

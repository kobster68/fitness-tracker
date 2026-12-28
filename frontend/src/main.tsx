import { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { FoodDictionary } from "./FoodDictionary";
import { NutritionDay, localDate } from "./FoodLog";
import "./style.css";

type Account = { username: string };
type AuthAction = "login" | "register" | "logout";

async function submitAuth(action: AuthAction, credentials?: Record<string, string>) {
  const response = await fetch(`/api/auth/${action}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Fitness-Request": "1",
    },
    body: credentials && JSON.stringify(credentials),
  });
  if (response.status === 429) {
    throw new Error("Too many attempts. Wait a minute and try again.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.detail || "The request failed. Please try again.");
  }
  return response;
}

function App() {
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [nutritionView, setNutritionView] = useState<"home" | "log" | "dictionary">("home");
  const [logDay, setLogDay] = useState(localDate);

  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store" });
        if (response.status === 401) {
          setAccount(null);
          return;
        }
        if (!response.ok) throw new Error();
        setAccount(await response.json());
      } catch {
        setError("Could not check your session. Refresh to try again.");
      }
    }

    void checkSession();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await submitAuth(mode, {
        username: String(data.get("username")),
        password: String(data.get("password")),
      });
      form.reset();
      if (mode === "register") {
        setMode("login");
        setMessage("Account created. You can now sign in.");
      } else {
        setAccount(await response.json());
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    setError("");
    try {
      await submitAuth("logout");
      setAccount(null);
      setNutritionView("home");
      setLogDay(localDate());
    } catch {
      setError("Could not sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const registering = mode === "register";

  return (
    <main>
      <h1>Fitness Tracker</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {account === undefined && !error && <p role="status">Checking your session…</p>}
      {account && (
        <>
          <section>
            <p>Signed in as <strong>{account.username}</strong></p>
            <button type="button" disabled={busy} onClick={handleLogout}>Sign out</button>
          </section>
          <nav className="nutrition-nav" aria-label="Nutrition">
            <button type="button" className={nutritionView === "home" ? "" : "secondary"}
              aria-pressed={nutritionView === "home"} onClick={() => setNutritionView("home")}>Home</button>
            <button type="button" className={nutritionView === "log" ? "" : "secondary"}
              aria-pressed={nutritionView === "log"} onClick={() => setNutritionView("log")}>Food log</button>
            <button type="button" className={nutritionView === "dictionary" ? "" : "secondary"}
              aria-pressed={nutritionView === "dictionary"} onClick={() => setNutritionView("dictionary")}>Food dictionary</button>
          </nav>
          {nutritionView === "dictionary" ? (
            <FoodDictionary key={account.username} />
          ) : (
            <NutritionDay key={account.username} day={logDay} onDayChange={setLogDay} view={nutritionView} />
          )}
        </>
      )}
      {account === null && (
        <section>
          <h2>{registering ? "Create an account" : "Sign in"}</h2>
          <form key={mode} onSubmit={handleSubmit}>
            <label htmlFor="username">Username</label>
            <input id="username" name="username" autoComplete="username"
              autoCapitalize="none" spellCheck={false} minLength={3}
              maxLength={registering ? 16 : 32} pattern="[A-Za-z0-9_]+" required />
            {registering && <p className="hint">3–16 letters, numbers, or underscores.</p>}
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password"
              autoComplete={registering ? "new-password" : "current-password"}
              minLength={registering ? 8 : undefined} maxLength={128} required />
            {registering && <p className="hint">Use at least 8 characters.</p>}
            <button type="submit" disabled={busy}>
              {registering ? "Create account" : "Sign in"}
            </button>
          </form>
          <button className="secondary" type="button" disabled={busy} onClick={() => {
            setMode(registering ? "login" : "register");
            setError("");
            setMessage("");
          }}>
            {registering ? "Back to sign in" : "Create an account"}
          </button>
        </section>
      )}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);

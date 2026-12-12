import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { BrowserRouter, Link, MemoryRouter, useLocation } from "react-router-dom";
import { supabase, supabaseConfigError } from "../lib/supabase.js";
import { fetchAppData, signIn, signOut, signUp } from "./api.js";
import { events, leaderboard, currentUser, myBetEventIds } from "./mockData.js";

const MOCK_DATA = { events, leaderboard, currentUser, myBetEventIds, isAuthenticated: false };

const DataContext = createContext(null);

function isUsableAppData(data) {
  return Boolean(
    data &&
      Array.isArray(data.events) &&
      Array.isArray(data.leaderboard) &&
      Array.isArray(data.myBetEventIds) &&
      data.currentUser &&
      typeof data.currentUser.balance === "number" &&
      typeof data.currentUser.rank === "number" &&
      typeof data.currentUser.changePct === "number"
  );
}

function AppShell() {
  const location = useLocation();
  const {
    backendConfigured,
    currentUser: user,
    isAuthenticated,
    refresh,
  } = useContext(DataContext);
  const [authMode, setAuthMode] = useState("sign_in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  const linkStyle = (path) => ({
    padding: "8px 16px",
    borderRadius: 6,
    color: location.pathname === path ? "var(--color-accent)" : "var(--color-text)",
    borderBottom: location.pathname === path ? "2px solid var(--color-accent)" : "2px solid transparent",
  });

  async function handleAuthSubmit(event) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthMessage("");
    try {
      if (authMode === "sign_up") {
        const result = await signUp(email, password, username, displayName || username);
        if (result.session) {
          await refresh();
          setAuthMessage("Account created and signed in.");
        } else {
          setAuthMode("sign_in");
          setAuthMessage("Account created. Check your email, then sign in.");
        }
      } else {
        await signIn(email, password);
        await refresh();
        setAuthMessage("Signed in.");
      }
    } catch (requestError) {
      setAuthMessage(requestError.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    setAuthBusy(true);
    setAuthMessage("");
    try {
      await signOut();
      await refresh();
      setAuthMessage("Signed out.");
    } catch (requestError) {
      setAuthMessage(requestError.message);
    } finally {
      setAuthBusy(false);
    }
  }

  return (
    <>
      <header className="app-header">
        <strong>VTRisk</strong>
        <nav className="app-nav">
          <Link to="/" style={linkStyle("/")}>Home</Link>
          <Link to="/leaderboard" style={linkStyle("/leaderboard")}>Leaderboard</Link>
          <Link to="/events" style={linkStyle("/events")}>Events</Link>
        </nav>
        <div className="account-controls">
          <div className="card account-balance">
            Balance <span className="accent-text">{user.balance.toLocaleString()}</span>
          </div>
          {isAuthenticated ? (
            <div className="account-signed-in">
              <span className="muted">Hi, {user.name}</span>
              <button type="button" onClick={handleSignOut} disabled={authBusy}>
                Sign out
              </button>
            </div>
          ) : backendConfigured ? (
            <details className="account-menu">
              <summary>Sign in / Sign up</summary>
              <form className="card account-form" onSubmit={handleAuthSubmit}>
                <h2>{authMode === "sign_up" ? "Create account" : "Sign in"}</h2>
                {authMode === "sign_up" && (
                  <>
                    <label>
                      Username
                      <input
                        autoComplete="username"
                        required
                        minLength={3}
                        maxLength={30}
                        value={username}
                        onChange={(event) => setUsername(event.target.value)}
                      />
                    </label>
                    <label>
                      Display name
                      <input
                        autoComplete="nickname"
                        value={displayName}
                        onChange={(event) => setDisplayName(event.target.value)}
                      />
                    </label>
                  </>
                )}
                <label>
                  Email
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    autoComplete={authMode === "sign_up" ? "new-password" : "current-password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </label>
                <button type="submit" disabled={authBusy}>
                  {authBusy ? "Please wait…" : authMode === "sign_up" ? "Create account" : "Sign in"}
                </button>
                <button
                  className="account-mode-button"
                  type="button"
                  onClick={() => {
                    setAuthMode(authMode === "sign_up" ? "sign_in" : "sign_up");
                    setAuthMessage("");
                  }}
                  disabled={authBusy}
                >
                  {authMode === "sign_up" ? "Already have an account? Sign in" : "New here? Create an account"}
                </button>
                {authMessage && <p role="status">{authMessage}</p>}
              </form>
            </details>
          ) : (
            <span className="muted account-demo-label">Demo mode</span>
          )}
        </div>
      </header>
      {backendConfigured && authMessage && !isAuthenticated && (
        <p className="account-notice" role="status">{authMessage}</p>
      )}
    </>
  );
}

function withAppShell(children) {
  return Children.map(children, (child) => {
    if (isValidElement(child) && (child.type === BrowserRouter || child.type === MemoryRouter)) {
      return cloneElement(
        child,
        undefined,
        <>
          <AppShell />
          {child.props.children}
        </>
      );
    }
    return child;
  });
}

// Loads the app's data once, from Supabase if it's configured and from
// mockData.js otherwise, and holds the app until it's ready.
export function DataProvider({ children }) {
  const [data, setData] = useState(supabase || supabaseConfigError ? null : MOCK_DATA);
  const [error, setError] = useState(supabaseConfigError);

  const refresh = useCallback(async () => {
    if (!supabase) {
      throw new Error("Connect Supabase before using account features.");
    }

    const payload = await fetchAppData();
    if (!isUsableAppData(payload)) {
      throw new Error("Invalid data received");
    }
    setData(payload);
    return payload;
  }, []);

  useEffect(() => {
    if (!supabase) return;
    refresh().catch(setError);
  }, [refresh]);

  if (error) {
    return <p className="page">Couldn't load data from Supabase: {error.message}</p>;
  }
  if (!data) {
    return <p className="page muted">Loading…</p>;
  }
  return (
    <DataContext.Provider
      value={{ ...data, backendConfigured: Boolean(supabase), refresh }}
    >
      {withAppShell(children)}
    </DataContext.Provider>
  );
}

// { events, leaderboard, currentUser, myBetEventIds, backendConfigured, refresh }
export function useData() {
  return useContext(DataContext);
}

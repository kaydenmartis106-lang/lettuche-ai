"use client";

import {
  acceptInvite, AuthError, login, MissingIdentityError, requestPasswordRecovery, signup, updateUser, type User,
} from "@netlify/identity";
import { LoaderCircle, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import Butterfly from "./butterfly";

export type AuthView = "login" | "signup" | "forgot" | "reset" | "invite";

function describe(error: unknown, view: AuthView) {
  if (error instanceof MissingIdentityError) return "Accounts aren't available here yet. They turn on once the site is published.";
  if (error instanceof AuthError) {
    if (error.status === 401 || error.status === 400) {
      return view === "login" ? "That email and password don't match. Check them and try again." : error.message;
    }
    if (error.status === 403) return "New registrations are closed right now.";
    if (error.status === 422) return /password/i.test(error.message) ? "Use a stronger password with at least 8 characters." : error.message;
    if (error.status === 429) return "Too many attempts. Wait a few minutes and try again.";
    return error.message || "Something went wrong. Try again.";
  }
  return "Something went wrong. Try again.";
}

export default function AuthDialog({ view, inviteToken, onView, onClose, onSignedIn }: {
  view: AuthView | null;
  inviteToken?: string;
  onView: (view: AuthView) => void;
  onClose: () => void;
  onSignedIn: (user: User) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    setError("");
    setInfo("");
    setPassword("");
  }, [view]);

  if (!view) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!view || busy) return;
    setBusy(true);
    setError("");
    setInfo("");
    try {
      if (view === "login") {
        onSignedIn(await login(email.trim(), password));
      } else if (view === "signup") {
        const user = await signup(email.trim(), password, { full_name: name.trim() });
        if (user.confirmedAt) onSignedIn(user);
        else setInfo(`Almost done! We sent a confirmation link to ${email.trim()}. Open it to activate your account.`);
      } else if (view === "forgot") {
        await requestPasswordRecovery(email.trim());
        setInfo("If that email has an account, a reset link is on its way.");
      } else if (view === "reset") {
        onSignedIn(await updateUser({ password }));
      } else if (view === "invite" && inviteToken) {
        onSignedIn(await acceptInvite(inviteToken, password));
      }
    } catch (err) {
      setError(describe(err, view));
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<AuthView, [string, string]> = {
    login: ["Welcome back", "Sign in to sync your chats, memory, and settings."],
    signup: ["Create your account", "Save conversations, teach KaydenGPT your preferences, and pick up anywhere."],
    forgot: ["Reset your password", "Enter your email and we'll send you a reset link."],
    reset: ["Choose a new password", "Set a new password to finish resetting your account."],
    invite: ["Accept your invite", "Choose a password to activate your account."],
  };
  const [title, subtitle] = titles[view];
  const needsEmail = view === "login" || view === "signup" || view === "forgot";
  const needsPassword = view !== "forgot";

  return (
    <div className="modal-layer" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title"
        onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
        <button className="icon-button modal-close" type="button" aria-label="Close" onClick={onClose}><X size={19} /></button>
        <div className="auth-mark"><Butterfly size={34} /></div>
        <h2 id="auth-title">{title}</h2>
        <p className="modal-subtitle">{subtitle}</p>

        <form className="auth-form" onSubmit={submit}>
          {view === "signup" && (
            <label>Name<input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={80} /></label>
          )}
          {needsEmail && (
            <label>Email<input type="email" required autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>
          )}
          {needsPassword && (
            <label>{view === "login" ? "Password" : "New password"}
              <input type="password" required minLength={view === "login" ? 1 : 8} autoFocus={!needsEmail}
                autoComplete={view === "login" ? "current-password" : "new-password"} value={password}
                onChange={(e) => setPassword(e.target.value)} placeholder={view === "login" ? "Your password" : "At least 8 characters"} />
            </label>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          {info && <p className="form-info" role="status">{info}</p>}
          <button className="primary-button" type="submit" disabled={busy}>
            {busy && <LoaderCircle size={16} className="spin" />}
            {{ login: "Sign in", signup: "Create account", forgot: "Send reset link", reset: "Save password", invite: "Activate account" }[view]}
          </button>
        </form>

        <div className="auth-switch">
          {view === "login" && <>
            <button type="button" onClick={() => onView("forgot")}>Forgot password?</button>
            <span>New here? <button type="button" onClick={() => onView("signup")}>Create an account</button></span>
          </>}
          {view === "signup" && <span>Already have an account? <button type="button" onClick={() => onView("login")}>Sign in</button></span>}
          {view === "forgot" && <button type="button" onClick={() => onView("login")}>Back to sign in</button>}
        </div>
      </section>
    </div>
  );
}

import { FormEvent, useState } from "react";
import { MultiFactorResolver, createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../firebase";
import { PENDING_JOIN } from "../widget";
import { SecondStep, needsSecondStep } from "./TwoStep";

const messages: Record<string, string> = {
  "auth/invalid-credential": "Wrong email or password.",
  "auth/email-already-in-use": "That email already has an account. Sign in instead.",
  "auth/weak-password": "Use at least 6 characters.",
  "auth/invalid-email": "That doesn't look like an email address.",
  "auth/network-request-failed": "No internet connection. You need to be online to sign in the first time.",
  "auth/too-many-requests": "Too many tries. Wait a minute and try again.",
};

export function AuthScreen() {
  // Opened from a team invite link: most people are new, so start on "Create account".
  const invited = !!localStorage.getItem(PENDING_JOIN);
  const [mode, setMode] = useState<"in" | "up">(invited ? "up" : "in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [resolver, setResolver] = useState<MultiFactorResolver | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      if (mode === "in") await signInWithEmailAndPassword(auth, email.trim(), password);
      else await createUserWithEmailAndPassword(auth, email.trim(), password);
    } catch (err: any) {
      const r = needsSecondStep(err);
      if (r) return setResolver(r);
      setError(messages[err?.code] ?? err?.message ?? "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    setError("");
    if (!email.trim()) return setError("Type your email first.");
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfo("Check your email for a reset link.");
    } catch (err: any) {
      setError(messages[err?.code] ?? err?.message);
    }
  }

  if (resolver) return <div className="center-screen"><SecondStep resolver={resolver} onCancel={() => { setResolver(null); setPassword(""); }} /></div>;

  return (
    <div className="center-screen">
      <form className="card auth" onSubmit={submit}>
        <img className="logo" src="./icon.png" alt="" />
        <h1>LumiTrack</h1>
        <p className="muted">
          {invited ? "You've been invited to a team. Create your account (or sign in), then you'll join the team." : mode === "in" ? "Sign in to sync your list across your devices." : "Create an account. Use the same one on your phone and PC."}
        </p>
        <input type="email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input type="password" placeholder="Password" autoComplete={mode === "in" ? "current-password" : "new-password"}
          value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
        {error && <div className="error">{error}</div>}
        {info && <div className="info">{info}</div>}
        <button className="primary" disabled={busy}>{busy ? "…" : mode === "in" ? "Sign in" : "Create account"}</button>
        <div className="auth-links">
          <button type="button" className="link" onClick={() => setMode(mode === "in" ? "up" : "in")}>
            {mode === "in" ? "New here? Create an account" : "Have an account? Sign in"}
          </button>
          {mode === "in" && <button type="button" className="link" onClick={reset}>Forgot password?</button>}
        </div>
      </form>
    </div>
  );
}

// 2-step verification with an authenticator app (Google Authenticator, Microsoft Authenticator, etc.).
// Firebase Auth enforces it: once it's on, a password alone no longer signs in to this account.
import { FormEvent, useState } from "react";
import {
  MultiFactorError, MultiFactorResolver, TotpMultiFactorGenerator, TotpSecret, User,
  getMultiFactorResolver, multiFactor, sendEmailVerification,
} from "firebase/auth";
import QRCode from "qrcode";
import { auth } from "../firebase";

const ISSUER = "LumiTrack";

function explain(err: any): string {
  switch (err?.code) {
    case "auth/invalid-verification-code": return "That code isn't right. Check the app and try the newest code.";
    case "auth/requires-recent-login": return "For your safety, sign out and sign in again, then try this straight away.";
    case "auth/unverified-email": return "Verify your email address first.";
    case "auth/operation-not-allowed":
    case "auth/admin-restricted-operation": return "2-step verification isn't switched on for LumiTrack yet. Please try again later.";
    case "auth/network-request-failed": return "No internet connection.";
    case "auth/too-many-requests": return "Too many tries. Wait a minute and try again.";
    default: return err?.message ?? "Something went wrong.";
  }
}

const cleanCode = (s: string) => s.replace(/\D/g, "").slice(0, 6);

/** Settings section: turn 2-step verification on or off for your own account. */
export function TwoStepSettings({ user }: { user: User }) {
  const [factors, setFactors] = useState(() => multiFactor(user).enrolledFactors);
  const [verified, setVerified] = useState(user.emailVerified);
  const [step, setStep] = useState<"idle" | "setup">("idle");
  const [secret, setSecret] = useState<TotpSecret | null>(null);
  const [qr, setQr] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const on = factors.length > 0;

  async function run(f: () => Promise<void>) {
    setError(""); setInfo(""); setBusy(true);
    try { await f(); } catch (e) { setError(explain(e)); } finally { setBusy(false); }
  }

  const sendVerify = () => run(async () => {
    await sendEmailVerification(user);
    setInfo(`We sent a link to ${user.email}. Open it, then tap "I've verified it".`);
  });
  const checkVerified = () => run(async () => {
    await user.reload();
    if (!user.emailVerified) throw new Error("Not verified yet. Open the link in the email first.");
    await user.getIdToken(true);
    setVerified(true);
  });
  const start = () => run(async () => {
    const session = await multiFactor(user).getSession();
    const s = await TotpMultiFactorGenerator.generateSecret(session);
    setSecret(s);
    setQr(await QRCode.toDataURL(s.generateQrCodeUrl(user.email ?? "LumiTrack", ISSUER), { margin: 1, width: 200 }));
    setCode("");
    setStep("setup");
  });
  const finish = (e: FormEvent) => { e.preventDefault(); run(async () => {
    await multiFactor(user).enroll(TotpMultiFactorGenerator.assertionForEnrollment(secret!, code), "Authenticator app");
    setFactors(multiFactor(user).enrolledFactors);
    setStep("idle"); setSecret(null);
    setInfo("2-step verification is on. From now on, signing in asks for a code from your authenticator app.");
  }); };
  const turnOff = () => {
    if (!confirm("Turn off 2-step verification? Your password alone will sign in again.")) return;
    run(async () => {
      for (const f of multiFactor(user).enrolledFactors) await multiFactor(user).unenroll(f);
      setFactors(multiFactor(user).enrolledFactors);
      setInfo("2-step verification is off.");
    });
  };

  return (
    <>
      <h2>2-step verification</h2>
      <div className="card-group twostep">
        {on ? (
          <div className="row">
            <span>✅ On: signing in needs your password and a code from your authenticator app.</span>
            <button className="danger" disabled={busy} onClick={turnOff}>Turn off</button>
          </div>
        ) : !verified ? (
          <div className="twostep-body">
            <p>Protect your account with a code from an authenticator app as well as your password. First, verify your email address.</p>
            <div className="twostep-actions">
              <button disabled={busy} onClick={sendVerify}>Send verification email</button>
              <button disabled={busy} onClick={checkVerified}>I've verified it</button>
            </div>
          </div>
        ) : step === "idle" ? (
          <div className="twostep-body">
            <p>Protect your account with a code from an authenticator app (such as Google Authenticator) as well as your password.</p>
            <button className="primary" disabled={busy} onClick={start}>Turn on</button>
          </div>
        ) : (
          <form className="twostep-body" onSubmit={finish}>
            <p><b>1.</b> In your authenticator app, add an account and scan this code.</p>
            {qr && <img className="twostep-qr" src={qr} alt="QR code for your authenticator app" />}
            <p className="muted small">Can't scan? Enter this key instead: <code className="twostep-key">{secret?.secretKey}</code></p>
            <p><b>2.</b> Type the 6-digit code the app shows.</p>
            <input inputMode="numeric" autoComplete="one-time-code" placeholder="123456" value={code}
              onChange={(e) => setCode(cleanCode(e.target.value))} autoFocus />
            <div className="twostep-actions">
              <button type="button" disabled={busy} onClick={() => { setStep("idle"); setSecret(null); }}>Cancel</button>
              <button className="primary" disabled={busy || code.length !== 6}>Turn on</button>
            </div>
          </form>
        )}
        {error && <div className="error">{error}</div>}
        {info && <div className="info">{info}</div>}
      </div>
    </>
  );
}

/** If signing in needs a second step, returns the resolver for it; otherwise rethrows. */
export function needsSecondStep(err: unknown): MultiFactorResolver | null {
  if ((err as any)?.code !== "auth/multi-factor-auth-required") return null;
  return getMultiFactorResolver(auth, err as MultiFactorError);
}

/** The code step of signing in. */
export function SecondStep({ resolver, onCancel }: { resolver: MultiFactorResolver; onCancel: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const hint = resolver.hints.find((h) => h.factorId === TotpMultiFactorGenerator.FACTOR_ID);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!hint) return;
    setError(""); setBusy(true);
    try { await resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code)); }
    catch (err) { setError(explain(err)); setBusy(false); }
  }

  return (
    <form className="card auth" onSubmit={submit}>
      <img className="logo" src="./icon.png" alt="" />
      <h1>Enter your code</h1>
      <p className="muted">Open your authenticator app and type the 6-digit code for LumiTrack.</p>
      <input inputMode="numeric" autoComplete="one-time-code" placeholder="123456" value={code}
        onChange={(e) => setCode(cleanCode(e.target.value))} autoFocus />
      {!hint && <div className="error">This account uses a sign-in method this version doesn't support.</div>}
      {error && <div className="error">{error}</div>}
      <button className="primary" disabled={busy || code.length !== 6 || !hint}>{busy ? "…" : "Verify"}</button>
      <div className="auth-links">
        <button type="button" className="link" onClick={onCancel}>Back</button>
      </div>
    </form>
  );
}

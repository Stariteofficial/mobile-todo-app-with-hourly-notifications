import { useEffect, useState } from "react";
import { User, signOut } from "firebase/auth";
import { auth } from "../firebase";
import { Settings, Task, deadlineLabel } from "../logic";
import { saveSettings } from "../store";
import { exactAlarmState, isAndroid, isDesktop, permissionState, requestExactAlarms, requestPermission, testNotification } from "../reminders";
import { Theme, getTheme, setTheme } from "../theme";
import { playTick, setSoundOn, soundOn } from "../sound";
import { quoteOn, setQuoteOn } from "../quotes";
import { TeamState } from "../team";
import { TeamSettings } from "./team/TeamSettings";
import { OwnerTeamSettings } from "./team/TeamView";
import { TwoStepSettings } from "./TwoStep";
import { HelpView } from "./Guide";
import { CURRENT, updateLink } from "../update";
import { openExternal } from "../team";

const hourLabel = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: "numeric" });

export function SettingsView({ uid, user, settings, tasks, team, update, onTour }: { uid: string; user: User; settings: Settings; tasks: Task[]; team: TeamState; update: string | null; onTour: () => void }) {
  const [help, setHelp] = useState(false);
  const [perm, setPerm] = useState<string>("…");
  const [theme, setThemeState] = useState<Theme>(getTheme());
  const [startAtLogin, setStartAtLogin] = useState<boolean | null>(null);
  const [exact, setExact] = useState("granted");
  const [sound, setSound] = useState(soundOn());
  const [quotes, setQuotes] = useState(quoteOn());
  const paused = settings.pausedUntil > Date.now();

  useEffect(() => {
    permissionState().then(setPerm);
    exactAlarmState().then(setExact);
    window.desktop?.getStartAtLogin().then(setStartAtLogin);
  }, []);

  if (help) return <HelpView onBack={() => setHelp(false)} onTour={onTour} />;
  const link = updateLink();
  return (
    <div className="settings">
      {update && (
        <div className="update-card">
          <div className="update-head">
            <span className="update-icon" aria-hidden="true">⬆️</span>
            <span><b>LumiTrack {update} is ready</b><div className="muted small">You have {CURRENT}.{link ? " It installs over this one; your tasks and account stay." : ""}</div></span>
          </div>
          <button className="primary" onClick={() => (link ? openExternal(link) : window.location.reload())}>{link ? "Download update" : "Refresh"}</button>
        </div>
      )}

      <h2>Help</h2>
      <div className="card-group">
        <button className="row nav-row" onClick={() => { setHelp(true); window.scrollTo(0, 0); }}>
          <span>❓ Help &amp; guide</span><span className="muted">›</span>
        </button>
      </div>

      <h2>Reminders</h2>
      <div className="card-group">
        <label className="row">
          <span>Hourly reminders for unfinished tasks</span>
          <input type="checkbox" className="switch" checked={settings.remindersOn}
            onChange={(e) => saveSettings(uid, { remindersOn: e.target.checked })} />
        </label>
        {team.me?.status === "active" && team.me.officeId && (
          <label className="row">
            <span>“Finish your list to check out” reminder</span>
            <select value={settings.checkOutReminder ?? ""} onChange={(e) => saveSettings(uid, { checkOutReminder: e.target.value || null })}>
              <option value="">Off</option>
              {["14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00"].map((t) => <option key={t} value={t}>{deadlineLabel(t)}</option>)}
            </select>
          </label>
        )}
        <label className="row">
          <span>Sunday 6 PM reminder if weekly goals are left</span>
          <input type="checkbox" className="switch" checked={settings.weeklyNudge}
            onChange={(e) => saveSettings(uid, { weeklyNudge: e.target.checked })} />
        </label>
        <label className="row">
          <span>Friday 5:30 PM reminder if weekly goals are left</span>
          <input type="checkbox" className="switch" checked={settings.fridayNudge !== false}
            onChange={(e) => saveSettings(uid, { fridayNudge: e.target.checked })} />
        </label>
        <div className="row">
          <span>Quiet hours</span>
          <span className="inline">
            <select value={settings.quietStart} onChange={(e) => saveSettings(uid, { quietStart: +e.target.value })}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
            </select>
            to
            <select value={settings.quietEnd} onChange={(e) => saveSettings(uid, { quietEnd: +e.target.value })}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
            </select>
          </span>
        </div>
        <div className="row">
          <span>{paused ? `Snoozed until ${new Date(settings.pausedUntil).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Snooze reminders"}</span>
          {paused ? (
            <button onClick={() => saveSettings(uid, { pausedUntil: 0 })}>Resume</button>
          ) : (
            <span className="inline">
              <button onClick={() => saveSettings(uid, { pausedUntil: Date.now() + 3600_000 })}>1 hour</button>
              <button onClick={() => saveSettings(uid, { pausedUntil: Date.now() + 3 * 3600_000 })}>3 hours</button>
            </span>
          )}
        </div>
        <div className="row">
          <span>
            Notifications on this device: <b>{perm === "granted" ? "allowed" : perm === "denied" ? "blocked" : "not set"}</b>
            {perm === "denied" && <div className="muted small">Turn them on in your {isAndroid ? "phone's app settings" : "system or browser settings"}.</div>}
          </span>
          {perm === "granted" ? (
            <button onClick={() => testNotification(tasks)}>Test</button>
          ) : perm !== "denied" ? (
            <button className="primary" onClick={async () => { await requestPermission(); setPerm(await permissionState()); }}>Allow</button>
          ) : null}
        </div>
        {isAndroid && perm === "granted" && exact !== "granted" && (
          <div className="row">
            <span>
              Exactly on the hour
              <div className="muted small">Without this, Android may deliver reminders a few minutes late.</div>
            </span>
            <button onClick={async () => { await requestExactAlarms(); setExact(await exactAlarmState()); }}>Allow</button>
          </div>
        )}
      </div>
      <p className="muted small">
        {isAndroid
          ? "Reminders are queued on your phone and arrive even when the app is closed. If you finish tasks on your PC, open the app on your phone to refresh them. If reminders are late or missing, turn off battery optimization for LumiTrack in your phone's settings."
          : isDesktop
            ? "Reminders arrive while LumiTrack is running. Closing the window keeps it running in the system tray (Windows) or menu bar (Mac)."
            : "Reminders arrive while this page is open."}
      </p>

      <h2>Appearance & sound</h2>
      <div className="card-group">
        <label className="row">
          <span>Show motivational quotes (app and widgets)</span>
          <input type="checkbox" className="switch" checked={quotes}
            onChange={(e) => { setQuoteOn(e.target.checked); setQuotes(e.target.checked); }} />
        </label>
        <label className="row">
          <span>Sound when I tick off a task</span>
          <input type="checkbox" className="switch" checked={sound}
            onChange={(e) => { setSoundOn(e.target.checked); setSound(e.target.checked); if (e.target.checked) playTick(); }} />
        </label>
        <div className="row">
          <span>Theme</span>
          <div className="seg small">
            {(["system", "light", "dark"] as Theme[]).map((t) => (
              <button key={t} className={theme === t ? "on" : ""} onClick={() => { setTheme(t); setThemeState(t); }}>
                {t[0].toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isDesktop && startAtLogin !== null && (
        <>
          <h2>Desktop</h2>
          <div className="card-group">
            <label className="row">
              <span>Start when I sign in to my computer</span>
              <input type="checkbox" className="switch" checked={startAtLogin}
                onChange={async (e) => { await window.desktop!.setStartAtLogin(e.target.checked); setStartAtLogin(e.target.checked); }} />
            </label>
          </div>
        </>
      )}

      <TeamSettings uid={uid} t={team} />
      <OwnerTeamSettings t={team} uid={uid} />

      {/* 2-step verification is offered to the team owner only, for now. */}
      {team.me?.role === "owner" && team.me.status === "active" && <TwoStepSettings user={user} />}

      <h2>Account</h2>
      <div className="card-group">
        <div className="row">
          <span>{user.email}</span>
          <button onClick={() => signOut(auth)}>Sign out</button>
        </div>
      </div>
      <p className="muted small center">LumiTrack {CURRENT}{update ? "" : /^\d+\.\d+\.\d+$/.test(CURRENT) ? " · Up to date" : ""}</p>
    </div>
  );
}

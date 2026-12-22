import { useEffect, useMemo, useState } from "react";
import { User } from "firebase/auth";
import { configured } from "./firebase";
import { activeOn, dayView, streaks, weekLabel, weekOf, weekView } from "./logic";
import { ADD_EVENT, ADD_GOAL_EVENT, updateWidget } from "./widget";
import { WeekView } from "./components/WeekView";
import { QUOTES_CHANGED } from "./quotes";
import { useData, useToday, useUser, saveDayStat } from "./store";
import { permissionState, requestPermission, updateReminders } from "./reminders";
import { AuthScreen } from "./components/AuthScreen";
import { TodayView } from "./components/TodayView";
import { HistoryView } from "./components/HistoryView";
import { SettingsView } from "./components/SettingsView";
import { HistoryIcon, SettingsIcon, TodayIcon, WeekIcon } from "./components/Icons";

type Tab = "today" | "week" | "history" | "settings";

export default function App() {
  if (!configured) {
    return (
      <div className="center-screen">
        <div className="card">
          <h1>Almost there</h1>
          <p>Add your Firebase settings to <code>src/firebase-config.ts</code>, then rebuild.</p>
        </div>
      </div>
    );
  }
  return <Signed />;
}

function Signed() {
  const user = useUser();
  if (user === undefined) return <div className="center-screen"><div className="spinner" /></div>;
  if (!user) {
    updateWidget(null);
    return <AuthScreen />;
  }
  return <Main user={user} />;
}

function Main({ user }: { user: User }) {
  const uid = user.uid;
  const today = useToday();
  const data = useData(uid);
  const [tab, setTab] = useState<Tab>("today");
  // Bumped when the quotes setting changes, so the widgets get updated.
  const [prefs, setPrefs] = useState(0);
  useEffect(() => {
    const bump = () => setPrefs((n) => n + 1);
    window.addEventListener(QUOTES_CHANGED, bump);
    return () => window.removeEventListener(QUOTES_CHANGED, bump);
  }, []);
  const view = useMemo(() => dayView(data.tasks, today), [data.tasks, today]);
  const streak = useMemo(() => streaks(data.stats, today), [data.stats, today]);
  const week = weekOf(today);
  const wv = useMemo(() => weekView(data.goals, week), [data.goals, week]);

  // Ask for notification permission once, right after signing in.
  useEffect(() => {
    permissionState().then((p) => { if (p === "prompt") requestPermission(); });
  }, []);

  // Keep hourly reminders in step with the list.
  useEffect(() => {
    if (data.loaded) updateReminders(data.tasks, data.settings, data.goals);
  }, [data.tasks, data.settings, data.goals, data.loaded]);

  // Keep the Android home-screen widgets up to date.
  useEffect(() => {
    if (data.loaded) {
      updateWidget({
        date: today, total: view.total, done: view.doneCount, streak: streak.current, active: activeOn(data.tasks, today), doneToday: view.done,
        week, goalsTotal: wv.total, goalsDone: wv.doneCount, activeGoals: wv.active, doneGoals: wv.done,
      });
    }
  }, [data.loaded, data.tasks, data.goals, today, view.total, view.doneCount, streak.current, week, wv, prefs]);

  // The widget's + button: show Today and focus the add box.
  useEffect(() => {
    const onAdd = () => {
      setTab("today");
      setTimeout(() => document.querySelector<HTMLInputElement>(".add-row input")?.focus(), 150);
    };
    const onAddGoal = () => setTab("week");
    window.addEventListener(ADD_EVENT, onAdd);
    window.addEventListener(ADD_GOAL_EVENT, onAddGoal);
    return () => {
      window.removeEventListener(ADD_EVENT, onAdd);
      window.removeEventListener(ADD_GOAL_EVENT, onAddGoal);
    };
  }, []);

  // Record today's progress (used for streaks and history).
  useEffect(() => {
    if (!data.loaded) return;
    const s = data.stats[today];
    if (!s || s.total !== view.total || s.done !== view.doneCount) {
      saveDayStat(uid, { date: today, total: view.total, done: view.doneCount });
    }
  }, [data.loaded, today, view.total, view.doneCount]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>{tab === "today" ? "Today" : tab === "week" ? "This week" : tab === "history" ? "History" : "Settings"}</h1>
          <div className="sub">
            {tab === "week" ? weekLabel(week) : new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
          </div>
        </div>
        {streak.current > 0 && (
          <button className="streak" onClick={() => setTab("history")} title="Streak: days in a row with everything done">
            🏆 {streak.current}
          </button>
        )}
      </header>

      <main>
        {tab === "today" && <TodayView uid={uid} tasks={data.tasks} view={view} today={today} settings={data.settings} loaded={data.loaded} />}
        {tab === "week" && <WeekView uid={uid} goals={data.goals} week={week} settings={data.settings} />}
        {tab === "history" && <HistoryView tasks={data.tasks} goals={data.goals} stats={data.stats} today={today} streak={streak} />}
        {tab === "settings" && <SettingsView uid={uid} user={user} settings={data.settings} tasks={data.tasks} />}
      </main>

      <nav className="tabs">
        {(["today", "week", "history", "settings"] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
            <span className="icon">{t === "today" ? <TodayIcon /> : t === "week" ? <WeekIcon /> : t === "history" ? <HistoryIcon /> : <SettingsIcon />}</span>
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </nav>
    </div>
  );
}

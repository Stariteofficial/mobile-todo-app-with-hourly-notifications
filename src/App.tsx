import { useEffect, useMemo, useRef, useState } from "react";
import { User } from "firebase/auth";
import { configured } from "./firebase";
import {
  DEFAULT_TEAM_START, MemberStatus, activeOn, autoCheck, dayKey, dayView, earnedBadges, isFreeDay, lastCheckIn, onTimeThisWeek, outsThisWeek, streaks, teamStreak, weekLabel,
  weekOf, weekView,
} from "./logic";
import { ADD_EVENT, ADD_GOAL_EVENT, JOIN_EVENT, PENDING_JOIN, updateWidget } from "./widget";
import { WeekView } from "./components/WeekView";
import { QUOTES_CHANGED } from "./quotes";
import { useData, useToday, useUser, saveDayStat } from "./store";
import { permissionState, requestPermission, updateReminders } from "./reminders";
import { AuthScreen } from "./components/AuthScreen";
import { TodayView } from "./components/TodayView";
import { HistoryView } from "./components/HistoryView";
import { SettingsView } from "./components/SettingsView";
import { Tour, tourSeen } from "./components/Guide";
import { useUpdate } from "./update";
import { HistoryIcon, SettingsIcon, TeamIcon, TodayIcon, WeekIcon } from "./components/Icons";
import { TeamView } from "./components/team/TeamView";
import { healMySponsor, isLeader, officesLedBy, saveBoard, saveStatus, useAnnouncements, useEvents, useOnBoard, useTeam } from "./team";
import { SponsorView, useMyPeople } from "./components/team/Sponsor";
import { TeamCards } from "./components/team/TeamCards";
import { Leaderboard } from "./components/team/Leaderboard";

type Tab = "today" | "week" | "team" | "history" | "settings";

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
  const team = useTeam(uid);
  const announcements = useAnnouncements(team.teamId, team.me);
  const events = useEvents(team.teamId, team.me);
  const onBoard = useOnBoard(team.teamId, uid);
  const leader = isLeader(team.me);
  // Sponsors who aren't leaders get a Team tab with just the people they sponsor.
  const sponsor = useMyPeople(team).length > 0;
  const teamTab = leader || sponsor;
  // Keep your own sponsor link up to date (a sponsor who left, or a change above you).
  const sponsorKey = team.me ? `${team.me.sponsorUid}|${team.me.sponsorStatus}|${(team.me.sponsorLine ?? []).join(",")}|${team.members.map((m) => `${m.uid}:${m.status}:${(m.sponsorLine ?? []).join(",")}`).join(";")}` : "";
  useEffect(() => { healMySponsor(team); }, [sponsorKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const led = officesLedBy(team.me, team.offices).map((o) => o.id);
  const waiting = leader ? team.members.filter((m) => m.status === "pending" && led.includes(m.officeId ?? "")).length : 0;
  // Opened from a team invite link: go straight to Settings → Team.
  const [weekMode, setWeekMode] = useState<"week" | "twelve">("week");
  const update = useUpdate();
  const [tour, setTour] = useState(() => !tourSeen());
  const [tab, setTab] = useState<Tab>(() => (localStorage.getItem(PENDING_JOIN) ? "settings" : "today"));
  const tabs: Tab[] = teamTab ? ["today", "week", "team", "history", "settings"] : ["today", "week", "history", "settings"];
  // Lost the leader role while on the Team tab.
  useEffect(() => { if (tab === "team" && team.loaded && !teamTab) setTab("today"); }, [tab, team.loaded, teamTab]);
  // Bumped when the quotes setting changes, so the widgets get updated.
  const [prefs, setPrefs] = useState(0);
  useEffect(() => {
    const bump = () => setPrefs((n) => n + 1);
    window.addEventListener(QUOTES_CHANGED, bump);
    return () => window.removeEventListener(QUOTES_CHANGED, bump);
  }, []);
  const view = useMemo(() => dayView(data.tasks, today), [data.tasks, today]);
  // Team members in an office check in and out each day.
  const inOffice = team.me?.status === "active" && !!team.me.officeId;
  const deadline = team.team?.checkInDeadline ?? "12:00";
  const freeDay = team.me?.freeDay ?? "none";
  const todayStat = data.stats[today];
  const checkedInToday = !!todayStat?.checkInAt;
  const joinedDay = team.me ? dayKey(new Date(team.me.joinedAt)) : today;
  const plainStreak = useMemo(() => streaks(data.stats, today), [data.stats, today]);
  // In a team, streaks count check-outs, with the free day and a weekly freeze.
  const tStreak = useMemo(() => (inOffice ? teamStreak(data.stats, today, freeDay, joinedDay) : null), [inOffice, data.stats, today, freeDay, joinedDay]);
  const streak = tStreak ? { current: tStreak.current, best: tStreak.best } : plainStreak;
  const badges = useMemo(() => (tStreak ? earnedBadges({ stats: data.stats, tasks: data.tasks, goals: data.goals, today, freeDay, joinedDay, streak: tStreak }) : []),
    [tStreak, data.stats, data.tasks, data.goals, today, freeDay, joinedDay]);
  const onTime = inOffice ? onTimeThisWeek(data.stats, today, freeDay, deadline, joinedDay) : null;
  const week = weekOf(today);
  const wv = useMemo(() => weekView(data.goals, week), [data.goals, week]);

  // Ask for notification permission once, right after signing in.
  useEffect(() => {
    permissionState().then((p) => { if (p === "prompt") requestPermission(); });
  }, []);


  // Keep hourly reminders (and the check-in reminder) in step with the list.
  useEffect(() => {
    const inTeam = team.me?.status === "active";
    const info = inTeam ? { deadline, freeDay, checkedInToday, checkedOutToday: !!todayStat?.checkOutAt, checkIns: inOffice, birthday: team.me?.birthday ?? null, name: team.me?.name } : null;
    if (data.loaded) updateReminders(data.tasks, data.settings, data.goals, info);
  }, [data.tasks, data.settings, data.goals, data.loaded, inOffice, deadline, freeDay, checkedInToday, todayStat?.checkOutAt, team.me?.status, team.me?.birthday, team.me?.name]); // eslint-disable-line react-hooks/exhaustive-deps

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
    const onJoin = () => setTab("settings");
    window.addEventListener(JOIN_EVENT, onJoin);
    window.addEventListener(ADD_EVENT, onAdd);
    window.addEventListener(ADD_GOAL_EVENT, onAddGoal);
    return () => {
      window.removeEventListener(ADD_EVENT, onAdd);
      window.removeEventListener(ADD_GOAL_EVENT, onAddGoal);
      window.removeEventListener(JOIN_EVENT, onJoin);
    };
  }, []);

  // Record today's progress (used for streaks and history), and check out automatically when everything's done.
  useEffect(() => {
    if (!data.loaded) return;
    const s = data.stats[today];
    const check = inOffice && data.statsLoaded ? autoCheck(s, view.total, view.doneCount, Date.now()) : null;
    if (!s || s.total !== view.total || s.done !== view.doneCount || check) {
      saveDayStat(uid, { date: today, total: view.total, done: view.doneCount, ...check });
    }
  }, [data.loaded, data.statsLoaded, today, view.total, view.doneCount, inOffice, data.stats[today]?.checkOutAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // The weekly leaderboard, for members who joined it.
  const boardEntry = inOffice && team.me ? (() => {
    const o = outsThisWeek(data.stats, today, freeDay, joinedDay);
    return { uid, name: team.me.name, officeId: team.me.officeId, week, outs: o.outs, days: o.days, onTime: onTime?.onTime ?? 0, goalsDone: wv.doneCount };
  })() : null;
  const boardKey = boardEntry ? JSON.stringify(boardEntry) : "";
  const lastBoard = useRef("");
  const joinBoard = () => { if (boardEntry && team.teamId) { lastBoard.current = boardKey; saveBoard(team.teamId, boardEntry); } };
  useEffect(() => {
    if (!onBoard || !boardEntry || !team.teamId || !data.statsLoaded || boardKey === lastBoard.current) return;
    lastBoard.current = boardKey;
    saveBoard(team.teamId, boardEntry).catch(() => { lastBoard.current = ""; });
  }, [onBoard, boardKey, team.teamId, data.statsLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // Share today's status with your team leaders' dashboard.
  const lastStatus = useRef("");
  useEffect(() => {
    if (!data.loaded || !data.statsLoaded || !inOffice || !team.teamId) return;
    const st: MemberStatus = {
      day: today, officeId: team.me!.officeId, total: view.total, done: view.doneCount,
      checkInAt: todayStat?.checkInAt ?? null, checkOutAt: todayStat?.checkOutAt ?? null,
      lastCheckInDay: lastCheckIn(data.stats), streak: streak.current, goalsTotal: wv.total, goalsDone: wv.doneCount,
      onTimeWeek: onTime?.onTime ?? 0, workDaysWeek: onTime?.days ?? 0, badges, updatedAt: 0,
    };
    const key = JSON.stringify(st);
    if (key === lastStatus.current) return;
    lastStatus.current = key;
    saveStatus(team.teamId, uid, { ...st, updatedAt: Date.now() }).catch(() => { lastStatus.current = ""; });
  }, [data.loaded, inOffice, team.teamId, team.me, today, view.total, view.doneCount, todayStat, data.stats, streak.current, wv.total, wv.doneCount, onTime?.onTime, onTime?.days, badges]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>{tab === "today" ? "Today" : tab === "week" ? (weekMode === "twelve" ? "12-week goals" : "This week") : tab === "team" ? "Team" : tab === "history" ? "History" : "Settings"}</h1>
          <div className="sub">
            {tab === "team" ? team.team?.name ?? "" : tab === "week" ? (weekMode === "twelve" ? "Up to 5 goals, step by step" : weekLabel(week)) : new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
          </div>
        </div>
        {streak.current > 0 && (
          <button className="streak" onClick={() => setTab("history")} title={inOffice ? "Streak: check-outs in a row" : "Streak: days in a row with everything done"}>
            🏆 {streak.current}
          </button>
        )}
      </header>

      <main>
        {tab === "today" && (
          <TodayView uid={uid} tasks={data.tasks} view={view} today={today} settings={data.settings} loaded={data.loaded}
            checkIn={inOffice ? { stat: todayStat, deadline, freeDay: isFreeDay(today, freeDay) } : null}
            top={<TeamCards uid={uid} t={team} today={today} announcements={announcements} events={events} />} />
        )}
        {tab === "week" && <WeekView uid={uid} goals={data.goals} week={week} settings={data.settings} today={today} mode={weekMode} setMode={setWeekMode}
          team={team.me?.status === "active" && team.team ? { anchor: team.team.twelveStart ?? DEFAULT_TEAM_START, name: team.team.name } : null} />}
        {tab === "team" && leader && <TeamView uid={uid} t={team} today={today} announcements={announcements} events={events} />}
        {tab === "team" && !leader && sponsor && <SponsorView t={team} today={today} header={<h2 className="people-title">My organization</h2>} />}
        {tab === "history" && <HistoryView tasks={data.tasks} goals={data.goals} stats={data.stats} today={today} streak={streak}
          team={tStreak ? { streak: tStreak, badges, onTime: onTime!, deadline, freeDay, joinedDay } : null}
          extra={inOffice ? <Leaderboard t={team} uid={uid} today={today} onBoard={onBoard} onJoin={joinBoard} /> : null} />}
        {tab === "settings" && <SettingsView uid={uid} user={user} settings={data.settings} tasks={data.tasks} team={team} update={update} onTour={() => setTour(true)} />}
      </main>

      <nav className="tabs">
        {tabs.map((t) => (
          <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
            <span className="icon">
              {t === "today" ? <TodayIcon /> : t === "week" ? <WeekIcon /> : t === "team" ? <TeamIcon /> : t === "history" ? <HistoryIcon /> : <SettingsIcon />}
              {t === "team" && waiting > 0 && <span className="dot">{waiting}</span>}
              {t === "settings" && update && <span className="dot small-dot" aria-label="Update ready" />}
            </span>
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </nav>
      {tour && <Tour onDone={() => setTour(false)} />}
    </div>
  );
}

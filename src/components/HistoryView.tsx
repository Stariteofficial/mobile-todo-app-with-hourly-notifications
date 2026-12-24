import { ReactNode, useState } from "react";
import { BADGES, DayStat, Goal, Task, TeamStreak, addDays, completedOn, parseDay, teamDayText, weekLabel, weekOf, weekSummary } from "../logic";

export interface TeamHistory {
  streak: TeamStreak;
  badges: string[];
  onTime: { onTime: number; days: number };
  deadline: string;
  freeDay: string;
  joinedDay: string;
}

interface Props {
  tasks: Task[];
  goals: Goal[];
  stats: Record<string, DayStat>;
  today: string;
  streak: { current: number; best: number };
  team?: TeamHistory | null;
  extra?: ReactNode;
}

export function HistoryView({ tasks, goals, stats, today, streak, team, extra }: Props) {
  const [range, setRange] = useState<7 | 30>(7);
  const days = Array.from({ length: range }, (_, i) => addDays(today, -i));
  const totalDone = days.reduce((n, d) => n + completedOn(tasks, d).length, 0);
  const perfect = days.filter((d) => stats[d] && stats[d].total > 0 && stats[d].done >= stats[d].total).length;

  return (
    <div className="history">
      <div className="stat-cards">
        <div className="stat"><div className="num">🏆 {streak.current}</div><div className="label">day streak</div></div>
        <div className="stat"><div className="num">{streak.best}</div><div className="label">best streak</div></div>
        {team
          ? <div className="stat"><div className="num">{team.onTime.onTime}<small>/{team.onTime.days}</small></div><div className="label">on time this week</div></div>
          : <div className="stat"><div className="num">{totalDone}</div><div className="label">done, last {range} days</div></div>}
      </div>
      <p className="muted small">
        {team
          ? "Your streak counts check-outs in a row (days you finished everything). Your free day never breaks it, and one missed day a week is covered by a 🧊 freeze."
          : "A streak counts days where you finished everything on your list."}
      </p>

      {team && <Badges earned={team.badges} />}
      {extra}

      <div className="seg">
        <button className={range === 7 ? "on" : ""} onClick={() => setRange(7)}>Week</button>
        <button className={range === 30 ? "on" : ""} onClick={() => setRange(30)}>30 days</button>
      </div>

      <div className="week-chart" aria-label="Tasks done per day">
        {[...days].reverse().map((d) => {
          const s = stats[d];
          const pct = s && s.total ? s.done / s.total : 0;
          return (
            <div key={d} className="col" title={`${d}: ${s ? `${s.done}/${s.total}` : "no data"}`}>
              <div className="col-bar"><div className={pct >= 1 ? "full" : ""} style={{ height: `${Math.max(pct * 100, s ? 4 : 0)}%` }} /></div>
              {range === 7 && <div className="col-label">{parseDay(d).toLocaleDateString(undefined, { weekday: "narrow" })}</div>}
            </div>
          );
        })}
      </div>
      <p className="muted small center">{perfect} of {range} days fully done</p>

      <WeeklyHistory goals={goals} today={today} />

      <h3 className="history-h">Daily tasks</h3>
      <ul className="days">
        {days.map((d) => {
          const done = completedOn(tasks, d);
          const s = stats[d];
          const inTeam = team && d >= team.joinedDay;
          if (!done.length && !s?.total && !inTeam) return null;
          return (
            <li key={d}>
              <div className="day-head">
                <span>{d === today ? "Today" : d === addDays(today, -1) ? "Yesterday" : parseDay(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
                <span className={`pill ${s && s.total && s.done >= s.total ? "good" : ""}`}>
                  {s ? `${s.done}/${s.total}` : done.length}
                </span>
              </div>
              {inTeam && <div className="small team-day">{teamDayText(d, s, { today, freeDay: team!.freeDay, deadline: team!.deadline, streak: team!.streak })}</div>}
              {done.length > 0 ? (
                <ul className="done-items">{done.map((t) => <li key={t.id}>✓ {t.title}</li>)}</ul>
              ) : s?.total ? (
                <div className="muted small">Nothing finished</div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Badges({ earned }: { earned: string[] }) {
  return (
    <>
      <h3 className="history-h">Badges · {earned.length} of {BADGES.length}</h3>
      <div className="badge-grid">
        {BADGES.map((b) => {
          const on = earned.includes(b.id);
          return (
            <div key={b.id} className={`badge-tile ${on ? "on" : ""}`} title={b.how}>
              <div className="badge-emoji">{b.emoji}</div>
              <div className="badge-name">{b.name}</div>
              {!on && <div className="badge-how">{b.how}</div>}
            </div>
          );
        })}
      </div>
    </>
  );
}

function WeeklyHistory({ goals, today }: { goals: Goal[]; today: string }) {
  const thisWeek = weekOf(today);
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(thisWeek, -7 * i))
    .map((w) => ({ w, ...weekSummary(goals, w) }))
    .filter((x) => x.total > 0);
  if (!weeks.length) return null;
  return (
    <>
      <h3 className="history-h">Weekly goals</h3>
      <ul className="days">
        {weeks.map(({ w, total, done }) => (
          <li key={w}>
            <div className="day-head">
              <span>{w === thisWeek ? "This week" : w === addDays(thisWeek, -7) ? "Last week" : weekLabel(w)}</span>
              <span className={`pill ${done.length >= total ? "good" : ""}`}>{done.length}/{total}</span>
            </div>
            {done.length > 0 ? (
              <ul className="done-items">{done.map((g) => <li key={g.id}>✓ {g.title}{g.target > 1 ? ` (${g.target}×)` : ""}</li>)}</ul>
            ) : (
              <div className="muted small">No goals finished</div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

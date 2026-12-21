import { useState } from "react";
import { DayStat, Task, addDays, completedOn, parseDay } from "../logic";

interface Props {
  tasks: Task[];
  stats: Record<string, DayStat>;
  today: string;
  streak: { current: number; best: number };
}

export function HistoryView({ tasks, stats, today, streak }: Props) {
  const [range, setRange] = useState<7 | 30>(7);
  const days = Array.from({ length: range }, (_, i) => addDays(today, -i));
  const totalDone = days.reduce((n, d) => n + completedOn(tasks, d).length, 0);
  const perfect = days.filter((d) => stats[d] && stats[d].total > 0 && stats[d].done >= stats[d].total).length;

  return (
    <div className="history">
      <div className="stat-cards">
        <div className="stat"><div className="num">🔥 {streak.current}</div><div className="label">day streak</div></div>
        <div className="stat"><div className="num">{streak.best}</div><div className="label">best streak</div></div>
        <div className="stat"><div className="num">{totalDone}</div><div className="label">done, last {range} days</div></div>
      </div>
      <p className="muted small">A streak counts days where you finished everything on your list.</p>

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

      <ul className="days">
        {days.map((d) => {
          const done = completedOn(tasks, d);
          const s = stats[d];
          if (!done.length && !s?.total) return null;
          return (
            <li key={d}>
              <div className="day-head">
                <span>{d === today ? "Today" : d === addDays(today, -1) ? "Yesterday" : parseDay(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
                <span className={`pill ${s && s.total && s.done >= s.total ? "good" : ""}`}>
                  {s ? `${s.done}/${s.total}` : done.length}
                </span>
              </div>
              {done.length > 0 ? (
                <ul className="done-items">{done.map((t) => <li key={t.id}>✓ {t.title}</li>)}</ul>
              ) : (
                <div className="muted small">Nothing finished</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

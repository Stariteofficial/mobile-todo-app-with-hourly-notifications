import { useMemo } from "react";
import {
  addDays, checkState, clockLabel, dayView, isFreeDay, isGoalDone, isLate, goalProgress, parseDay, repeatLabel, isRepeating, weekOf, weekView,
  MemberStatus, Task,
} from "../../logic";
import { useData } from "../../store";
import { Member, TeamState, badgeFor, openExternal, useContact, whatsappLink } from "../../team";
import { initials, missedFor, stateText } from "./Dashboard";

/** What a leader sees for one member: today's list, weekly goals and the last two weeks of check-ins. */
export function MemberDay({ t, m, status, today, onBack }: { t: TeamState; m: Member; status: MemberStatus | undefined; today: string; onBack: () => void }) {
  const data = useData(m.uid);
  const phone = useContact(t.teamId!, m.uid);
  const deadline = t.team?.checkInDeadline ?? "12:00";
  const view = useMemo(() => dayView(data.tasks, today), [data.tasks, today]);
  const week = weekOf(today);
  const wv = useMemo(() => weekView(data.goals, week), [data.goals, week]);
  const st = checkState(status, today, deadline, m.freeDay);
  const missed = missedFor(m, status, today);
  const badge = badgeFor(m, t.team, t.offices);
  const office = t.offices.find((o) => o.id === m.officeId);
  const pct = view.total ? Math.round((view.doneCount / view.total) * 100) : 0;

  const joined = dayKeyOf(m.joinedAt);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, -i)).filter((d) => d >= joined);

  return (
    <div className="member-day">
      <button className="link back" onClick={onBack}>‹ Team</button>
      <div className="md-head">
        <span className="avatar big">{initials(m.name)}</span>
        <div>
          <h2 className="md-name">{m.name}</h2>
          <div className="muted small">{office?.name}{badge ? <> · <span className="badge">{badge}</span></> : null}</div>
        </div>
      </div>
      <div className={`checkin ${st === "late" ? "late" : st === "out" ? "done" : "in"}`}>
        <b>{stateText(st, status)}</b>
        {missed >= 3 && <div className="small">⚠️ No check-in for {missed} days</div>}
      </div>
      {phone && (
        <button onClick={() => openExternal(whatsappLink(`Hi ${m.name.split(" ")[0]}, `, phone))}>💬 WhatsApp {m.name.split(" ")[0]}</button>
      )}

      <h2>Today · {view.doneCount} of {view.total} done</h2>
      {view.total > 0 && <div className="bar"><div style={{ width: `${pct}%` }} /></div>}
      <ul className="list ro">
        {!data.loaded && <li className="task"><span className="muted">Loading…</span></li>}
        {data.loaded && view.total === 0 && <li className="task"><span className="muted">Nothing on their list today.</span></li>}
        {[...view.starred, ...view.normal].map((x) => <RoRow key={x.id} task={x} done={false} />)}
        {view.done.map((x) => <RoRow key={x.id} task={x} done />)}
      </ul>

      <h2>This week's goals · {wv.doneCount} of {wv.total}</h2>
      <ul className="list ro">
        {wv.total === 0 && <li className="task"><span className="muted">No weekly goals.</span></li>}
        {[...wv.active, ...wv.done].map((g) => (
          <li key={g.id} className={`task ${isGoalDone(g, week) ? "done" : ""}`}>
            <span className={`check ${isGoalDone(g, week) ? "on" : ""}`}>{isGoalDone(g, week) ? "✓" : ""}</span>
            <div className="task-main">
              <div className="task-title">{g.title}</div>
              {g.assignedBy && <div className="badges"><span className="badge from">From {g.fromLabel}</span></div>}
            </div>
            {g.target > 1 && <span className="goal-count">{goalProgress(g, week)} / {g.target}</span>}
          </li>
        ))}
      </ul>

      <h2>{days.length < 14 ? "Since joining" : "Last 2 weeks"}</h2>
      <div className="card-group">
        {days.map((d) => {
          const s = data.stats[d];
          const free = isFreeDay(d, m.freeDay);
          const label = parseDay(d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
          let text: string;
          if (s?.checkOutAt) text = `🏁 Checked out ${clockLabel(s.checkOutAt)}${s.checkInAt ? ` · in ${clockLabel(s.checkInAt)}${isLate(s.checkInAt, deadline) ? " (late)" : ""}` : ""}`;
          else if (s?.checkInAt) text = `${isLate(s.checkInAt, deadline) ? "🟠 Late check-in" : "✅ Checked in"} ${clockLabel(s.checkInAt)}`;
          else if (d === today) text = free ? "🌴 Free day" : "⏳ Not checked in yet";
          else if (free) text = "🌴 Free day";
          else text = "❌ Missed";
          return (
            <div className="row" key={d}>
              <span className="small nowrap">{label}</span>
              <span className="small right">{text}{s && s.total > 0 ? ` · ${s.done}/${s.total}` : ""}</span>
            </div>
          );
        })}
      </div>
      <p className="muted small">You can see {m.name.split(" ")[0]}'s lists but not change them.</p>
    </div>
  );
}

const dayKeyOf = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

function RoRow({ task, done }: { task: Task; done: boolean }) {
  return (
    <li className={`task ${done ? "done" : ""}`}>
      <span className={`check ${done ? "on" : ""}`}>{done ? "✓" : ""}</span>
      <div className="task-main">
        <div className="task-title">{task.starred ? "★ " : ""}{task.title}</div>
        {(task.assignedBy || isRepeating(task)) && (
          <div className="badges">
            {task.assignedBy && <span className="badge from">From {task.fromLabel}</span>}
            {isRepeating(task) && <span className="badge">↻ {repeatLabel(task.repeatDays)}</span>}
          </div>
        )}
      </div>
    </li>
  );
}

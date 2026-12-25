import { useMemo } from "react";
import {
  BADGES, addDays, checkState, dayKey, dayView, earnedBadges, isGoalDone, goalProgress, onTimeThisWeek, parseDay, repeatLabel, isRepeating,
  teamDayText, teamStreak, weekOf, weekView, MemberStatus, Task,
} from "../../logic";
import { TwelveWeeks } from "../TwelveWeeks";
import { useData } from "../../store";
import { Member, TeamState, badgeFor, openExternal, removePhoto, useContact, usePhoto, whatsappLink } from "../../team";
import { Avatar } from "./Avatar";
import { missedFor, stateText } from "./Dashboard";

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

  const joined = dayKey(new Date(m.joinedAt));
  const ts = useMemo(() => teamStreak(data.stats, today, m.freeDay, joined), [data.stats, today, m.freeDay, joined]);
  const badges = useMemo(() => earnedBadges({ stats: data.stats, tasks: data.tasks, goals: data.goals, today, freeDay: m.freeDay, joinedDay: joined, streak: ts }),
    [data.stats, data.tasks, data.goals, today, m.freeDay, joined, ts]);
  const onTime = onTimeThisWeek(data.stats, today, m.freeDay, deadline, joined);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, -i)).filter((d) => d >= joined);

  const photo = usePhoto(m.uid);
  // The owner, or the leader of this member's office, can take down a photo.
  const canRemovePhoto = t.me?.uid !== m.uid && (t.me?.role === "owner" || (t.me?.role === "leader" && t.me.officeId === m.officeId));
  return (
    <div className="member-day">
      <button className="link back" onClick={onBack}>‹ Team</button>
      <div className="md-head">
        <Avatar uid={m.uid} name={m.name} className="xl" />
        <div>
          <h2 className="md-name">{m.name}</h2>
          <div className="muted small">{office?.name}{badge ? <> · <span className="badge">{badge}</span></> : null}</div>
          {m.sponsorStatus === "accepted" && m.sponsorUid && (
            <div className="muted small">🤝 Sponsor: {t.members.find((x) => x.uid === m.sponsorUid)?.name ?? "former member"}</div>
          )}
          {photo && canRemovePhoto && (
            <button className="link small danger-text" onClick={() => { if (confirm(`Remove ${m.name}'s photo? They can add a new one.`)) removePhoto(t.teamId!, m.uid).catch(() => {}); }}>Remove photo</button>
          )}
        </div>
      </div>
      <div className={`checkin ${st === "late" ? "late" : st === "out" ? "done" : "in"}`}>
        <b>{stateText(st, status)}</b>
        {missed >= 3 && <div className="small">⚠️ No check-in for {missed} days</div>}
      </div>
      {phone && (
        <button onClick={() => openExternal(whatsappLink(`Hi ${m.name.split(" ")[0]}, `, phone))}>💬 WhatsApp {m.name.split(" ")[0]}</button>
      )}

      <div className="stat-cards md-stats">
        <div className="stat"><div className="num">🏆 {ts.current}</div><div className="label">streak (best {ts.best})</div></div>
        <div className="stat"><div className="num">{onTime.onTime}<small>/{onTime.days}</small></div><div className="label">on time this week</div></div>
        <div className="stat"><div className="num">{badges.length}<small>/{BADGES.length}</small></div><div className="label">badges</div></div>
      </div>
      {badges.length > 0 && (
        <div className="badges-row" title={badges.map((b) => BADGES.find((x) => x.id === b)!.name).join(", ")}>
          {badges.map((b) => { const x = BADGES.find((y) => y.id === b)!; return <span key={b} className="badge">{x.emoji} {x.name}</span>; })}
        </div>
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
              {g.assignedBy && <div className="badges"><span className="badge from"><Avatar uid={g.by} name={g.fromLabel ?? ""} className="tiny" /> From {g.fromLabel}</span></div>}
            </div>
            {g.target > 1 && <span className="goal-count">{goalProgress(g, week)} / {g.target}</span>}
          </li>
        ))}
      </ul>

      <h2>{days.length < 14 ? "Since joining" : "Last 2 weeks"}</h2>
      <div className="card-group">
        {days.map((d) => {
          const s = data.stats[d];
          const label = parseDay(d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
          const text = teamDayText(d, s, { today, freeDay: m.freeDay, deadline, streak: ts });
          return (
            <div className="row" key={d}>
              <span className="small nowrap">{label}</span>
              <span className="small right">{text}{s && s.total > 0 ? ` · ${s.done}/${s.total}` : ""}</span>
            </div>
          );
        })}
      </div>
      <h2>12-week goals</h2>
      <TwelveWeeks uid={m.uid} goals={data.goals} today={today} readOnly />

      <p className="muted small">You can see {m.name.split(" ")[0]}'s lists but not change them.</p>
    </div>
  );
}


function RoRow({ task, done }: { task: Task; done: boolean }) {
  return (
    <li className={`task ${done ? "done" : ""}`}>
      <span className={`check ${done ? "on" : ""}`}>{done ? "✓" : ""}</span>
      <div className="task-main">
        <div className="task-title">{task.starred ? "★ " : ""}{task.title}</div>
        {(task.assignedBy || isRepeating(task)) && (
          <div className="badges">
            {task.assignedBy && <span className="badge from"><Avatar uid={task.by} name={task.fromLabel ?? ""} className="tiny" /> From {task.fromLabel}</span>}
            {isRepeating(task) && <span className="badge">↻ {repeatLabel(task.repeatDays)}</span>}
          </div>
        )}
      </div>
    </li>
  );
}

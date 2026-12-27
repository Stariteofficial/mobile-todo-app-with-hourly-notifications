import { useEffect, useRef, useState } from "react";
import {
  BigGoal, Cycle, Goal, MAX_BIG_GOALS, Track, addDays, bigProgress, cycleElapsed, cycleEnd, cycleOver, cycleWeek, daysBetween,
  goalProgress, parseDay, teamCycleStart, trackOf, weekOf,
} from "../logic";
import { addBigGoal, addWeeklyAction, deleteBigGoal, deleteGoal, dismissMoved, moveCycle, startCycle, updateBigGoal, useTwelve } from "../store";

const TRACK: Record<Track, string> = { on: "🟢 On track", slight: "🟠 Slightly behind", behind: "🔴 Behind", done: "✅ Done" };
const fmt = (d: string, year = false) => parseDay(d).toLocaleDateString(undefined, { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) });
const newId = () => Math.random().toString(36).slice(2, 10);

function detail(g: BigGoal) {
  if (g.mode === "number") return `${g.current} of ${g.target}${g.unit ? ` ${g.unit}` : ""}`;
  return `${g.steps.filter((s) => s.done).length} of ${g.steps.length} steps`;
}

/**
 * Week tab → 12 weeks. With readOnly, a leader's view of a member's goals.
 * In a team, everyone shares the team's 12 weeks (team.anchor, then every 12 weeks): a member's own 12 weeks
 * that started on another date are moved to the team's, keeping goals and progress.
 */
export function TwelveWeeks({ uid, goals, today, readOnly, team }: {
  uid: string; goals: Goal[]; today: string; readOnly?: boolean; team?: { anchor: string; name: string } | null;
}) {
  const { cycles, bigGoals, loaded } = useTwelve(uid);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const cycle = cycles[cycles.length - 1];
  const teamStart = team ? teamCycleStart(team.anchor, today) : null;
  const moving = useRef("");
  useEffect(() => {
    if (readOnly || !loaded || !cycle || !teamStart || cycle.start === teamStart || cycleOver(cycle, today)) return;
    const key = cycle.id + teamStart;
    if (moving.current === key) return;
    moving.current = key;
    moveCycle(uid, cycle, teamStart).catch(() => { moving.current = ""; });
  }, [readOnly, loaded, cycle, teamStart, today, uid]);
  if (!loaded) return <div className="empty"><div className="spinner" /></div>;

  if (!cycle) return readOnly ? <p className="muted">No 12-week goals yet.</p> : <StartCycle uid={uid} today={today} team={team ?? null} teamStart={teamStart} />;
  const mine = bigGoals.filter((g) => g.cycleId === cycle.id);
  if (cycleOver(cycle, today) && !readOnly) return <Review uid={uid} cycle={cycle} goals={mine} today={today} start={teamStart} />;

  const started = today >= cycle.start;
  const elapsed = started ? cycleElapsed(cycle, today) : 0;
  const overall = mine.length ? mine.reduce((n, g) => n + bigProgress(g), 0) / mine.length : 0;
  const open = mine.find((g) => g.id === openId);
  if (open && !readOnly) return <GoalDetail uid={uid} g={open} cycle={cycle} goals={goals} today={today} onBack={() => setOpenId(null)} />;

  return (
    <div className="twelve">
      {!readOnly && cycle.movedFrom && (
        <div className="moved-note">
          <b>📅 Your 12 weeks now start on {fmt(cycle.start)}</b>
          <span>{team ? `The whole ${team.name} starts together. ` : ""}Your goals and progress are kept, and weekly actions now run until {fmt(cycleEnd(cycle))}.</span>
          <button className="link" onClick={() => dismissMoved(uid, cycle)}>Got it</button>
        </div>
      )}
      <div className="cycle-card">
        <div className="cycle-top">
          <b>{started ? `Week ${Math.min(12, cycleWeek(cycle, today))} of 12` : `Starts ${fmt(cycle.start)}`}</b>
          <span className="muted small">{fmt(cycle.start)} – {fmt(cycleEnd(cycle))}{started ? ` · ${daysBetween(today, cycleEnd(cycle))} days left` : ""}</span>
        </div>
        <div className="cycle-bars">
          <div><span className="small muted">Time used: {Math.round(elapsed * 100)}%</span><div className="bar thin grey"><div style={{ width: `${elapsed * 100}%` }} /></div></div>
          <div><span className="small muted">Goals overall: {Math.round(overall * 100)}%</span><div className="bar thin"><div style={{ width: `${overall * 100}%` }} /></div></div>
        </div>
      </div>

      <div className="section-title">{readOnly ? "Goals" : "My goals"} ({mine.length} of {MAX_BIG_GOALS})</div>
      {mine.length === 0 && <p className="muted">{readOnly ? "No goals yet." : "What do you want to achieve in these 12 weeks? Add up to 5 goals."}</p>}
      {mine.map((g) => {
        const p = bigProgress(g);
        return (
          <button key={g.id} className="big-goal" disabled={readOnly} onClick={() => setOpenId(g.id)}>
            <div className="bg-top"><b>{g.title}</b><span className="bg-pct">{Math.round(p * 100)}%</span></div>
            {g.why && <div className="muted small">{g.why}</div>}
            <div className="bar thin"><div style={{ width: `${p * 100}%` }} /></div>
            <div className="bg-bottom small"><span>{detail(g)}</span><span className={`track ${started ? trackOf(p, elapsed) : ""}`}>{started ? TRACK[trackOf(p, elapsed)] : `Starts ${fmt(cycle.start)}`}</span></div>
          </button>
        );
      })}
      {!readOnly && mine.length < MAX_BIG_GOALS && (adding
        ? <AddBigGoal uid={uid} cycle={cycle} order={mine.length} onDone={() => setAdding(false)} />
        : <button className="primary wide" onClick={() => setAdding(true)}>+ Add a goal (up to {MAX_BIG_GOALS})</button>)}
      {!readOnly && <p className="muted small">Weekly actions you add to a goal appear in This week every week until the 12 weeks end.</p>}
    </div>
  );
}

function StartCycle({ uid, today, team, teamStart }: { uid: string; today: string; team: { name: string } | null; teamStart: string | null }) {
  const thisMon = weekOf(today);
  const nextMon = addDays(thisMon, 7);
  if (team && teamStart) {
    const begun = today >= teamStart;
    const end = addDays(teamStart, 12 * 7 - 1);
    return (
      <div className="empty">
        <div className="big">🗓️</div>
        <p><b>Plan your next 12 weeks</b><br />The {team.name}'s 12 weeks run <b>{fmt(teamStart)} – {fmt(end)}</b>
          {begun ? <> (now in week {cycleWeek({ id: "", start: teamStart, createdAt: 0 }, today)} of 12)</> : null}. Pick up to 5 goals and see whether you're on track.</p>
        <div className="actions center-actions">
          <button className="primary" onClick={() => startCycle(uid, teamStart)}>{begun ? "Join the team's 12 weeks" : `Start with the team on ${fmt(teamStart)}`}</button>
        </div>
        {!begun && <p className="muted small">You can add your goals now. “On track” shows from {fmt(teamStart)}.</p>}
      </div>
    );
  }
  return (
    <div className="empty">
      <div className="big">🗓️</div>
      <p><b>Plan your next 12 weeks</b><br />Pick up to 5 goals, break them into steps or weekly actions, and see whether you're on track.</p>
      <div className="actions center-actions">
        <button className="primary" onClick={() => startCycle(uid, thisMon)}>Start this week ({fmt(thisMon)})</button>
        <button onClick={() => startCycle(uid, nextMon)}>Start next Monday ({fmt(nextMon)})</button>
      </div>
    </div>
  );
}

function AddBigGoal({ uid, cycle, order, onDone }: { uid: string; cycle: Cycle; order: number; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [why, setWhy] = useState("");
  const [mode, setMode] = useState<"number" | "steps">("number");
  const [target, setTarget] = useState(10);
  const [unit, setUnit] = useState("");
  const save = () => {
    if (!title.trim()) return;
    addBigGoal(uid, { cycleId: cycle.id, title: title.trim(), why: why.trim(), mode, target: Math.max(1, target), unit: unit.trim(), current: 0, steps: [], order });
    onDone();
  };
  return (
    <div className="card-group pad form">
      <label><span>Goal</span><input autoFocus value={title} maxLength={80} placeholder="e.g. Close 20 new clients" onChange={(e) => setTitle(e.target.value)} /></label>
      <label><span>Why it matters (optional)</span><input value={why} maxLength={120} placeholder="e.g. To hit our sales target" onChange={(e) => setWhy(e.target.value)} /></label>
      <div>
        <span className="label">Measure progress</span>
        <div className="seg small">
          <button className={mode === "number" ? "on" : ""} onClick={() => setMode("number")}>By number</button>
          <button className={mode === "steps" ? "on" : ""} onClick={() => setMode("steps")}>By steps</button>
        </div>
      </div>
      {mode === "number" ? (
        <div className="inline left">
          <span>Target</span>
          <input type="number" inputMode="numeric" min={1} className="num-input" value={target} onChange={(e) => setTarget(+e.target.value)} />
          <input value={unit} maxLength={20} placeholder="e.g. clients" className="unit-input" onChange={(e) => setUnit(e.target.value)} />
        </div>
      ) : <div className="muted small">You'll add the steps next.</div>}
      <div className="actions">
        <button onClick={onDone}>Cancel</button>
        <button className="primary" disabled={!title.trim()} onClick={save}>Add goal</button>
      </div>
    </div>
  );
}

function GoalDetail({ uid, g, cycle, goals, today, onBack }: { uid: string; g: BigGoal; cycle: Cycle; goals: Goal[]; today: string; onBack: () => void }) {
  const [step, setStep] = useState("");
  const [action, setAction] = useState("");
  const [times, setTimes] = useState(1);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(g.title);
  const [why, setWhy] = useState(g.why);
  const [target, setTarget] = useState(g.target);
  const p = bigProgress(g);
  const elapsed = today >= cycle.start ? cycleElapsed(cycle, today) : 0;
  const week = weekOf(today);
  const actions = goals.filter((x) => x.bigGoalId === g.id);
  const setSteps = (steps: BigGoal["steps"]) => updateBigGoal(uid, g.id, { steps });

  return (
    <div className="twelve">
      <button className="link back" onClick={onBack}>‹ 12 weeks</button>
      {editing ? (
        <div className="card-group pad form">
          <label><span>Goal</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label><span>Why it matters</span><input value={why} onChange={(e) => setWhy(e.target.value)} /></label>
          {g.mode === "number" && <label><span>Target</span><input type="number" min={1} value={target} onChange={(e) => setTarget(+e.target.value)} /></label>}
          <div className="actions">
            <button className="danger" onClick={() => { if (confirm(`Delete "${g.title}" and its weekly actions?`)) { deleteBigGoal(uid, g.id, goals); onBack(); } }}>Delete</button>
            <span className="spacer" />
            <button onClick={() => setEditing(false)}>Cancel</button>
            <button className="primary" onClick={() => { updateBigGoal(uid, g.id, { title: title.trim() || g.title, why: why.trim(), target: Math.max(1, target) }); setEditing(false); }}>Save</button>
          </div>
        </div>
      ) : (
        <div className="bg-head">
          <div className="bg-top"><h2>{g.title}</h2><button onClick={() => setEditing(true)}>Edit</button></div>
          {g.why && <p className="muted">{g.why}</p>}
          <div className="bg-top"><b className="bg-pct big">{Math.round(p * 100)}%</b><span className={`track ${trackOf(p, elapsed)}`}>{TRACK[trackOf(p, elapsed)]}</span></div>
          <div className="bar"><div style={{ width: `${p * 100}%` }} /></div>
        </div>
      )}

      {g.mode === "number" ? (
        <>
          <div className="section-title">Where you are</div>
          <div className="card-group pad number-progress">
            <button onClick={() => updateBigGoal(uid, g.id, { current: Math.max(0, g.current - 1) })} aria-label="One less">−</button>
            <div><input type="number" min={0} value={g.current} onChange={(e) => updateBigGoal(uid, g.id, { current: Math.max(0, +e.target.value || 0) })} />
              <div className="muted small">of {g.target}{g.unit ? ` ${g.unit}` : ""}</div></div>
            <button className="primary" onClick={() => updateBigGoal(uid, g.id, { current: g.current + 1 })} aria-label="One more">+</button>
          </div>
        </>
      ) : (
        <>
          <div className="section-title">Steps ({g.steps.filter((s) => s.done).length} of {g.steps.length})</div>
          <ul className="list">
            {g.steps.map((s) => (
              <li key={s.id} className={`task ${s.done ? "done" : ""}`}>
                <button className={`check ${s.done ? "on" : ""}`} onClick={() => setSteps(g.steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))}>{s.done ? "✓" : ""}</button>
                <div className="task-main"><div className="task-title">{s.title}</div></div>
                <button className="icon-btn" aria-label="Remove step" onClick={() => setSteps(g.steps.filter((x) => x.id !== s.id))}>✕</button>
              </li>
            ))}
          </ul>
          <form className="add-row inline-add" onSubmit={(e) => { e.preventDefault(); if (step.trim()) { setSteps([...g.steps, { id: newId(), title: step.trim(), done: false }]); setStep(""); } }}>
            <input placeholder="Add a step, e.g. Design homepage" value={step} onChange={(e) => setStep(e.target.value)} />
            <button className="primary add-btn" disabled={!step.trim()}>Add</button>
          </form>
        </>
      )}

      <div className="section-title">Weekly actions</div>
      <ul className="list">
        {actions.length === 0 && <li className="task"><span className="muted small">Things to do every week, like “Call 10 prospects”. They show in This week until the 12 weeks end.</span></li>}
        {actions.map((a) => (
          <li key={a.id} className="task">
            <div className="task-main"><div className="task-title">{a.title}{a.target > 1 ? ` · ${a.target}× a week` : ""}</div>
              <div className="muted small">This week: {goalProgress(a, week)} / {a.target}</div></div>
            <button className="icon-btn" aria-label="Remove action" onClick={() => { if (confirm(`Remove "${a.title}" from your weekly goals?`)) deleteGoal(uid, a.id); }}>✕</button>
          </li>
        ))}
      </ul>
      <form className="add-row inline-add" onSubmit={(e) => {
        e.preventDefault();
        if (!action.trim()) return;
        addWeeklyAction(uid, { title: action.trim(), target: times, bigGoal: g, fromWeek: week < cycle.start ? cycle.start : week, endWeek: weekOf(cycleEnd(cycle)) },
          Math.max(0, ...goals.map((x) => x.order)) + 1);
        setAction(""); setTimes(1);
      }}>
        <input placeholder="Add a weekly action" value={action} onChange={(e) => setAction(e.target.value)} />
        <select value={times} onChange={(e) => setTimes(+e.target.value)} aria-label="Times a week">
          {[1, 2, 3, 4, 5, 6, 7, 10].map((n) => <option key={n} value={n}>{n}× a week</option>)}
        </select>
        <button className="primary add-btn" disabled={!action.trim()}>Add</button>
      </form>
    </div>
  );
}

function Review({ uid, cycle, goals, today, start }: { uid: string; cycle: Cycle; goals: BigGoal[]; today: string; start: string | null }) {
  const unfinished = goals.filter((g) => bigProgress(g) < 1);
  const [carry, setCarry] = useState<string[]>(unfinished.map((g) => g.id));
  const done = goals.filter((g) => bigProgress(g) >= 1).length;
  const avg = goals.length ? goals.reduce((n, g) => n + bigProgress(g), 0) / goals.length : 0;
  return (
    <div className="twelve">
      <div className="cycle-card">
        <b>🎉 Your 12 weeks are over</b>
        <div className="muted small">{fmt(cycle.start)} – {fmt(cycleEnd(cycle), true)}</div>
        <p>You fully achieved <b>{done} of {goals.length}</b> goals, with <b>{Math.round(avg * 100)}%</b> progress overall.</p>
      </div>
      {goals.map((g) => (
        <div key={g.id} className="big-goal">
          <div className="bg-top"><b>{g.title}</b><span className="bg-pct">{Math.round(bigProgress(g) * 100)}%</span></div>
          <div className="small muted">{detail(g)}</div>
          {bigProgress(g) < 1 && (
            <label className="check-row small">
              <input type="checkbox" checked={carry.includes(g.id)} onChange={(e) => setCarry(e.target.checked ? [...carry, g.id] : carry.filter((x) => x !== g.id))} />
              <span>Carry over to the next 12 weeks</span>
            </label>
          )}
        </div>
      ))}
      <button className="primary wide" onClick={() => startCycle(uid, start ?? weekOf(today), goals.filter((g) => carry.includes(g.id)))}>
        Start the next 12 weeks
      </button>
    </div>
  );
}

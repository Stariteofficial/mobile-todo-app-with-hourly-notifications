import { Avatar } from "./team/Avatar";
import { FormEvent, useEffect, useState } from "react";
import { Goal, Settings, goalCarriedWeeks, goalProgress, isGoalDone, weekView } from "../logic";
import { addGoal, deleteGoal, restoreGoal, stepGoal, updateGoal } from "../store";
import { UndoBar, announceDeleted, useSwipe } from "./Swipe";
import { playAllDone, playTick } from "../sound";
import { quoteOn } from "../quotes";
import { QuoteCard } from "./QuoteCard";
import { ADD_GOAL_EVENT } from "../widget";
import { TwelveWeeks } from "./TwelveWeeks";

interface Props {
  uid: string;
  goals: Goal[];
  week: string;
  settings: Settings;
  today: string;
  mode: "week" | "twelve";
  setMode: (m: "week" | "twelve") => void;
  /** The team's shared 12 weeks, for team members. */
  team?: { anchor: string; name: string } | null;
}

export function WeekView({ uid, goals, week, today, mode, setMode, team }: Props) {
  const view = weekView(goals, week);
  const pct = view.total ? Math.round((view.doneCount / view.total) * 100) : 0;
  const remaining = view.total - view.doneCount;

  function step(g: Goal, by: 1 | -1) {
    if (by === 1) {
      const finishes = goalProgress(g, week) + 1 >= g.target;
      (finishes && remaining === 1 ? playAllDone : playTick)();
    }
    stepGoal(uid, g, week, by);
  }

  const switcher = (
    <div className="seg week-switch">
      <button className={mode === "week" ? "on" : ""} onClick={() => setMode("week")}>This week</button>
      <button className={mode === "twelve" ? "on" : ""} onClick={() => setMode("twelve")}>12 weeks</button>
    </div>
  );
  if (mode === "twelve") return <div className="week">{switcher}<TwelveWeeks uid={uid} goals={goals} today={today} team={team} /></div>;

  return (
    <div className="week">
      <UndoBar />
      {switcher}
      <AddGoal uid={uid} week={week} nextOrder={Math.max(0, ...goals.map((g) => g.order)) + 1} />

      {view.total > 0 ? (
        <div className="progress">
          <div className="progress-label">
            <span className="strong">{view.doneCount === view.total ? "🔥 All weekly goals done! 🎉" : `🔥 ${view.doneCount} of ${view.total} goals`}</span>
            <span>{pct}%</span>
          </div>
          <div className="bar"><div style={{ width: `${pct}%` }} /></div>
        </div>
      ) : (
        <div className="empty">
          <div className="big">🎯</div>
          <p>No goals for this week yet.<br />Add something bigger than a daily task, like "Gym 3 times".</p>
        </div>
      )}

      {view.active.length > 0 && (
        <ul className="list goals">
          {view.active.map((g) => <GoalRow key={g.id} uid={uid} goal={g} week={week} onStep={step} />)}
        </ul>
      )}
      {view.done.length > 0 && (
        <section>
          <div className="section-title">Done this week ({view.done.length})</div>
          <ul className="list goals">
            {view.done.map((g) => <GoalRow key={g.id} uid={uid} goal={g} week={week} onStep={step} />)}
          </ul>
        </section>
      )}

      {quoteOn() && view.total > 0 && <QuoteCard mood={remaining === 0 ? "allDone" : "normal"} />}
    </div>
  );
}

function AddGoal({ uid, week, nextOrder }: { uid: string; week: string; nextOrder: number }) {
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState(1);
  const [repeat, setRepeat] = useState(false);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const focus = () => setTimeout(() => document.querySelector<HTMLInputElement>(".add-goal input")?.focus(), 150);
    window.addEventListener(ADD_GOAL_EVENT, focus);
    return () => window.removeEventListener(ADD_GOAL_EVENT, focus);
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    addGoal(uid, { title: t, target, repeat, weekStart: week }, nextOrder);
    setTitle("");
    setTarget(1);
    setRepeat(false);
    setMore(false);
  }

  return (
    <form className="add add-goal" onSubmit={submit}>
      <div className="add-row">
        <input placeholder="Add a weekly goal…" value={title} onChange={(e) => setTitle(e.target.value)} enterKeyHint="done" />
        <button type="button" className={`icon-btn ${more || target > 1 || repeat ? "on" : ""}`} onClick={() => setMore(!more)} title="Options">⋯</button>
        <button className="primary add-btn" disabled={!title.trim()}>Add</button>
      </div>
      {more && <GoalOptions target={target} setTarget={setTarget} repeat={repeat} setRepeat={setRepeat} />}
    </form>
  );
}

function GoalOptions(p: { target: number; setTarget: (n: number) => void; repeat: boolean; setRepeat: (b: boolean) => void }) {
  return (
    <div className="goal-options">
      <div className="opt">
        <span>How many times</span>
        <span className="stepper">
          <button type="button" onClick={() => p.setTarget(Math.max(1, p.target - 1))} aria-label="Fewer">−</button>
          <b>{p.target === 1 ? "Once" : `${p.target}×`}</b>
          <button type="button" onClick={() => p.setTarget(Math.min(50, p.target + 1))} aria-label="More">+</button>
        </span>
      </div>
      <label className="opt">
        <span>Repeat every week</span>
        <input type="checkbox" className="switch" checked={p.repeat} onChange={(e) => p.setRepeat(e.target.checked)} />
      </label>
    </div>
  );
}

function GoalRow({ uid, goal, week, onStep }: { uid: string; goal: Goal; week: string; onStep: (g: Goal, by: 1 | -1) => void }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(goal.title);
  const [target, setTarget] = useState(goal.target);
  const [repeat, setRepeat] = useState(goal.repeat);
  const progress = goalProgress(goal, week);
  const done = isGoalDone(goal, week);
  const carried = goalCarriedWeeks(goal, week);
  const swipe = useSwipe(!goal.assignedBy, () => { deleteGoal(uid, goal.id); announceDeleted(goal.title, () => restoreGoal(uid, goal)); });

  function save(e: FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    const patch: Partial<Goal> = { title: t, target, repeat };
    // Switching kind keeps this week's progress.
    if (repeat && !goal.repeat) patch.counts = { ...goal.counts, [week]: goal.count };
    if (!repeat && goal.repeat) Object.assign(patch, { count: progress, doneWeek: progress >= target ? week : null, weekStart: week });
    if (!repeat && goal.repeat === repeat) patch.doneWeek = goal.count >= target ? goal.doneWeek ?? week : null;
    updateGoal(uid, goal.id, patch);
    setEditing(false);
  }

  if (editing) {
    return (
      <li className="task editing">
        <form onSubmit={save}>
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
          <GoalOptions target={target} setTarget={setTarget} repeat={repeat} setRepeat={setRepeat} />
          <div className="edit-actions">
            <button type="button" className="danger" onClick={() => { if (confirm(`Delete "${goal.title}"?`)) deleteGoal(uid, goal.id); }}>Delete</button>
            <span className="spacer" />
            <button type="button" onClick={() => { setEditing(false); setTitle(goal.title); setTarget(goal.target); setRepeat(goal.repeat); }}>Cancel</button>
            <button className="primary">Save</button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className={`goal-swipe ${swipe.offset ? "swiping" : ""}`}>
    {swipe.offset !== 0 && (
      <button type="button" className="swipe-delete" tabIndex={swipe.open ? 0 : -1}
        onClick={() => { deleteGoal(uid, goal.id); announceDeleted(goal.title, () => restoreGoal(uid, goal)); }}>Delete</button>
    )}
    <div className={`goal ${done ? "done" : ""}`} {...swipe.handlers}
      style={{ transform: swipe.offset ? `translateX(${swipe.offset}px)` : undefined, transition: swipe.dragging ? "none" : "transform 0.2s ease" }}>
      <div className="goal-top">
        {goal.target === 1 ? (
          <button className={`check ${done ? "on" : ""}`} onClick={() => onStep(goal, done ? -1 : 1)} aria-label={done ? "Mark not done" : "Mark done"}>
            {done ? "✓" : ""}
          </button>
        ) : null}
        <div className="task-main" onClick={() => {
          if (swipe.consumeClick()) return;
          if (goal.assignedBy) alert(`${goal.fromLabel} gave you this goal, so only they can change or remove it. You can tick it off.`);
          else setEditing(true);
        }}>
          <div className="task-title">{goal.title}</div>
          {(goal.repeat || carried > 0 || goal.assignedBy || goal.bigGoalId) && (
            <div className="badges">
              {goal.assignedBy && <span className="badge from"><Avatar uid={goal.by} name={goal.fromLabel ?? ""} className="tiny" /> From {goal.fromLabel}</span>}
              {goal.bigGoalId && <span className="badge">🗓️ {goal.bigGoalTitle}</span>}
              {goal.repeat && !goal.bigGoalId && <span className="badge">↻ Every week</span>}
              {carried > 0 && <span className="badge warn">carried over {carried === 1 ? "from last week" : `${carried} weeks`}</span>}
            </div>
          )}
        </div>
        {goal.target > 1 && <span className="goal-count">{progress} / {goal.target}</span>}
      </div>
      {goal.target > 1 && (
        <div className="goal-bottom">
          <div className="pips">
            {goal.target <= 14
              ? Array.from({ length: goal.target }, (_, i) => <span key={i} className={i < progress ? "on" : ""} />)
              : <div className="bar thin"><div style={{ width: `${Math.min(100, (progress / goal.target) * 100)}%` }} /></div>}
          </div>
          {progress > 0 && <button className="step minus" onClick={() => onStep(goal, -1)} aria-label="Undo one">−1</button>}
          {!done && <button className="step" onClick={() => onStep(goal, 1)}>+1</button>}
        </div>
      )}
    </div>
    </li>
  );
}

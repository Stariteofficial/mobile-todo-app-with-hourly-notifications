import { Avatar } from "./team/Avatar";
import { FormEvent, ReactNode, useState } from "react";
import {
  DndContext, DragEndEvent, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors,
} from "@dnd-kit/core";
import {
  SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { DayStat, DayView, Settings, Task, carriedDays, clockLabel, deadlineLabel, isDoneOn, isLate, isOnDay, isRepeating, repeatLabel } from "../logic";
import { addTask, deleteTask, postList, restoreTask, saveOrder, saveSettings, setDone, updateTask } from "../store";
import { RepeatPicker } from "./RepeatPicker";
import { playAllDone, playTick } from "../sound";
import { quoteOn } from "../quotes";
import { QuoteCard } from "./QuoteCard";
import { UndoBar, announceDeleted, useSwipe } from "./Swipe";

interface Props {
  uid: string;
  tasks: Task[];
  view: DayView;
  today: string;
  settings: Settings;
  loaded: boolean;
  /** Team members: today's check-in, and the deadline ("12:00"). */
  checkIn?: { stat: DayStat | undefined; deadline: string; freeDay: boolean } | null;
  /** Team cards (birthdays, announcements, coming up) shown at the top. */
  top?: ReactNode;
}

export function TodayView({ uid, tasks, view, today, settings, loaded, checkIn, top }: Props) {
  const [showDone, setShowDone] = useState(true);
  const [showOther, setShowOther] = useState(false);
  const otherRepeats = tasks.filter((t) => isRepeating(t) && !isOnDay(t, today));
  const pct = view.total ? Math.round((view.doneCount / view.total) * 100) : 0;
  const paused = settings.pausedUntil > Date.now();

  return (
    <div className="today">
      {top}
      {checkIn && loaded && <CheckInCard uid={uid} today={today} total={view.total} {...checkIn} />}

      <AddTask uid={uid} today={today} nextOrder={Math.max(0, ...tasks.map((t) => t.order)) + 1} />

      {view.total > 0 && (
        <div className="progress">
          <div className="progress-label">
            <span className="strong">{view.doneCount === view.total ? "🔥 All done for today! 🎉" : `🔥 ${view.doneCount} of ${view.total} done`}</span>
            <span>{pct}%</span>
          </div>
          <div className="bar"><div style={{ width: `${pct}%` }} /></div>
        </div>
      )}

      {paused && (
        <div className="banner">
          Reminders snoozed until {new Date(settings.pausedUntil).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
          <button className="link" onClick={() => saveSettings(uid, { pausedUntil: 0 })}>Resume</button>
        </div>
      )}

      {loaded && view.total === 0 && (
        <div className="empty">
          <div className="big">☀️</div>
          <p>Nothing on your list yet.<br />Add something you want to get done today.</p>
        </div>
      )}

      {view.starred.length > 0 && <Section title="★ Starred" uid={uid} tasks={view.starred} today={today} remaining={view.total - view.doneCount} />}
      {view.normal.length > 0 && <Section title={view.starred.length ? "Tasks" : ""} uid={uid} tasks={view.normal} today={today} remaining={view.total - view.doneCount} />}

      {view.done.length > 0 && (
        <section>
          <button className="section-title toggle" onClick={() => setShowDone(!showDone)}>
            {showDone ? "▾" : "▸"} Done today ({view.done.length})
          </button>
          {showDone && (
            <ul className="list">
              {view.done.map((t) => <TaskRow key={t.id} uid={uid} task={t} today={today} />)}
            </ul>
          )}
        </section>
      )}

      {quoteOn() && view.total > 0 && (
        <QuoteCard mood={view.doneCount === view.total ? "allDone" : tasks.some((t) => carriedDays(t, today) > 0) ? "keepGoing" : "normal"} />
      )}

      <UndoBar />

      {otherRepeats.length > 0 && (
        <section>
          <button className="section-title toggle" onClick={() => setShowOther(!showOther)}>
            {showOther ? "▾" : "▸"} Repeating, not today ({otherRepeats.length})
          </button>
          {showOther && (
            <ul className="list muted-list">
              {otherRepeats.map((t) => <TaskRow key={t.id} uid={uid} task={t} today={today} offDay />)}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function CheckInCard({ uid, today, total, stat, deadline, freeDay }: { uid: string; today: string; total: number; stat: DayStat | undefined; deadline: string; freeDay: boolean }) {
  const inAt = stat?.checkInAt ?? null;
  const outAt = stat?.checkOutAt ?? null;
  if (outAt) {
    return <div className="checkin done">🏁 <b>Checked out at {clockLabel(outAt)}.</b> Everything's done. Well done!</div>;
  }
  if (inAt) {
    const late = isLate(inAt, deadline);
    return (
      <div className={`checkin ${late ? "late" : "in"}`}>
        {late ? "🟠" : "✅"} <b>{late ? "Late check-in" : "Checked in"} at {clockLabel(inAt)}.</b> You'll check out automatically when everything's done.
      </div>
    );
  }
  const now = new Date();
  const pastDeadline = isLate(now.getTime(), deadline);
  return (
    <div className="checkin post">
      <div>
        <b>{freeDay ? "It's your free day" : pastDeadline ? `The check-in deadline was ${deadlineLabel(deadline)}` : `Check in by ${deadlineLabel(deadline)}`}</b>
        <div className="muted small">
          {freeDay ? "No check-in is expected today, but you can still post your list."
            : total ? "Add today's tasks, then post your list so your team leader can see it."
            : "Add today's tasks first, then post your list."}
        </div>
      </div>
      <button className="primary" disabled={!total} onClick={() => postList(uid, today)}>Post today's list</button>
    </div>
  );
}

function AddTask({ uid, today, nextOrder }: { uid: string; today: string; nextOrder: number }) {
  const [title, setTitle] = useState("");
  const [starred, setStarred] = useState(false);
  const [repeatDays, setRepeatDays] = useState<number[] | null>(null);
  const [showRepeat, setShowRepeat] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    addTask(uid, { title: t, starred, repeatDays: repeatDays?.length ? repeatDays : null, date: today }, nextOrder);
    setTitle("");
    setStarred(false);
    setRepeatDays(null);
    setShowRepeat(false);
  }

  return (
    <form className="add" onSubmit={submit}>
      <div className="add-row">
        <input placeholder="Add a task…" value={title} onChange={(e) => setTitle(e.target.value)} enterKeyHint="done" />
        <button type="button" className={`icon-btn star ${starred ? "on" : ""}`} onClick={() => setStarred(!starred)} title="Star">
          {starred ? "★" : "☆"}
        </button>
        <button type="button" className={`icon-btn ${repeatDays?.length ? "on" : ""}`} onClick={() => setShowRepeat(!showRepeat)} title="Repeat">
          ↻
        </button>
        <button className="primary add-btn" disabled={!title.trim()}>Add</button>
      </div>
      {showRepeat && <RepeatPicker value={repeatDays} onChange={setRepeatDays} />}
    </form>
  );
}

function Section({ title, uid, tasks, today, remaining }: { title: string; uid: string; tasks: Task[]; today: string; remaining: number }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 0, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = tasks.map((t) => t.id);
    saveOrder(uid, arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id))));
  }
  return (
    <section>
      {title && <div className="section-title">{title}</div>}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          <ul className="list">
            {tasks.map((t) => <TaskRow key={t.id} uid={uid} task={t} today={today} sortable remaining={remaining} />)}
          </ul>
        </SortableContext>
      </DndContext>
    </section>
  );
}

function TaskRow({ uid, task, today, sortable, offDay, remaining = 0 }: { uid: string; task: Task; today: string; sortable?: boolean; offDay?: boolean; remaining?: number }) {
  const s = useSortable({ id: task.id, disabled: !sortable });
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [repeatDays, setRepeatDays] = useState<number[] | null>(task.repeatDays);
  const done = isDoneOn(task, today);
  const carried = carriedDays(task, today);
  const swipe = useSwipe(!task.assignedBy, () => swipeDelete(uid, task));

  const style = sortable ? { transform: CSS.Transform.toString(s.transform), transition: s.transition } : undefined;

  function save(e: FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    const rd = repeatDays?.length ? repeatDays : null;
    const patch: Partial<Task> = { title: t, repeatDays: rd };
    // Switching between one-off and repeating keeps today's done state sensible.
    if (!isRepeating(task) && rd) patch.doneDates = task.done && task.doneDate ? [task.doneDate] : [];
    if (isRepeating(task) && !rd) Object.assign(patch, { done: task.doneDates.includes(today), doneDate: task.doneDates.includes(today) ? today : null, date: today });
    updateTask(uid, task.id, patch);
    setEditing(false);
  }

  if (editing) {
    return (
      <li className="task editing">
        <form onSubmit={save}>
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
          <RepeatPicker value={repeatDays} onChange={setRepeatDays} />
          <div className="edit-actions">
            <button type="button" className="danger" onClick={() => { if (confirm(`Delete "${task.title}"?`)) deleteTask(uid, task.id); }}>
              Delete
            </button>
            <span className="spacer" />
            <button type="button" onClick={() => { setEditing(false); setTitle(task.title); setRepeatDays(task.repeatDays); }}>Cancel</button>
            <button className="primary">Save</button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li ref={s.setNodeRef} style={style} className={`task-swipe ${swipe.offset ? "swiping" : ""} ${s.isDragging ? "dragging" : ""}`}>
    {swipe.offset !== 0 && (
      <button type="button" className="swipe-delete" onClick={() => swipeDelete(uid, task)} tabIndex={swipe.open ? 0 : -1}>Delete</button>
    )}
    <div className={`task ${done ? "done" : ""} ${s.isDragging ? "dragging" : ""}`} {...swipe.handlers}
      style={{ transform: swipe.offset ? `translateX(${swipe.offset}px)` : undefined, transition: swipe.dragging ? "none" : "transform 0.2s ease" }}>
      {sortable && (
        <span className="handle" {...s.attributes} {...s.listeners} aria-label="Drag to reorder">⋮⋮</span>
      )}
      {!offDay && <button className={`check ${done ? "on" : ""}`} onClick={() => {
        if (!done) (remaining === 1 ? playAllDone : playTick)();
        setDone(uid, task, today, !done);
      }} aria-label={done ? "Mark not done" : "Mark done"}>
        {done ? "✓" : ""}
      </button>}
      <div className="task-main" onClick={() => {
        if (swipe.consumeClick()) return;
        if (task.assignedBy) alert(`${task.fromLabel} gave you this task, so only they can change or remove it. You can tick it off.`);
        else setEditing(true);
      }}>
        <div className="task-title">{task.title}</div>
        {(isRepeating(task) || carried > 0 || task.assignedBy) && (
          <div className="badges">
            {task.assignedBy && <span className="badge from"><Avatar uid={task.by} name={task.fromLabel ?? ""} className="tiny" /> From {task.fromLabel}</span>}
            {isRepeating(task) && <span className="badge">↻ {repeatLabel(task.repeatDays)}</span>}
            {carried > 0 && <span className="badge warn">carried over {carried === 1 ? "from yesterday" : `${carried} days`}</span>}
          </div>
        )}
      </div>
      {!done && !offDay && (
        <button className={`icon-btn star ${task.starred ? "on" : ""}`} onClick={() => updateTask(uid, task.id, { starred: !task.starred })} aria-label="Star">
          {task.starred ? "★" : "☆"}
        </button>
      )}
    </div>
    </li>
  );
}

function swipeDelete(uid: string, task: Task) {
  deleteTask(uid, task.id);
  announceDeleted(task.title, () => restoreTask(uid, task));
}

import { FormEvent, PointerEvent as ReactPointerEvent, ReactNode, useEffect, useRef, useState } from "react";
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

      <UndoBar uid={uid} />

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
            {task.assignedBy && <span className="badge from">From {task.fromLabel}</span>}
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

// ---------- Swipe left to delete ----------

const DELETED_EVENT = "lumitrack:task-deleted";
const REVEAL = 88; // width of the Delete button

function swipeDelete(uid: string, task: Task) {
  deleteTask(uid, task.id);
  window.dispatchEvent(new CustomEvent(DELETED_EVENT, { detail: task }));
}

/**
 * Horizontal swipe on a row: a short swipe left shows the Delete button, a long one deletes.
 * Vertical movement is left to scrolling (touch-action: pan-y), and the drag handle keeps reordering.
 */
function useSwipe(enabled: boolean, onDelete: () => void) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; base: number; width: number; axis: "x" | "y" | null } | null>(null);
  const moved = useRef(false);
  const open = offset <= -REVEAL;

  // Close an open row when another is touched.
  useEffect(() => {
    if (!open) return;
    const close = () => setOffset(0);
    window.addEventListener("lumitrack:swipe-start", close);
    return () => window.removeEventListener("lumitrack:swipe-start", close);
  }, [open]);

  const handlers = enabled ? {
    onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
      if ((e.target as HTMLElement).closest(".handle, button, input")) return;
      if (!open) window.dispatchEvent(new Event("lumitrack:swipe-start"));
      start.current = { x: e.clientX, y: e.clientY, base: offset, width: e.currentTarget.offsetWidth, axis: null };
      moved.current = false;
    },
    onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
      const s = start.current;
      if (!s) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (!s.axis) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        s.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        if (s.axis === "x") { e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); }
      }
      if (s.axis !== "x") return;
      moved.current = true;
      setOffset(Math.min(0, Math.max(-s.width, s.base + dx)));
    },
    onPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
      const s = start.current;
      start.current = null;
      setDragging(false);
      if (!s || s.axis !== "x") return;
      const end = Math.min(0, s.base + (e.clientX - s.x));
      if (end < -s.width * 0.55) { setOffset(-s.width); onDelete(); }
      else setOffset(end < -REVEAL / 2 ? -REVEAL : 0);
    },
    onPointerCancel() { start.current = null; setDragging(false); setOffset((o) => (o < -REVEAL / 2 ? -REVEAL : 0)); },
  } : {};

  return {
    offset, dragging, open, handlers,
    /** True if this click ends a swipe (or closes an open row), so it shouldn't open the editor. */
    consumeClick() {
      if (moved.current) { moved.current = false; return true; }
      if (offset !== 0) { setOffset(0); return true; }
      return false;
    },
  };
}

/** "Task deleted · Undo" for a few seconds after a swipe. */
function UndoBar({ uid }: { uid: string }) {
  const [task, setTask] = useState<Task | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const on = (e: Event) => {
      setTask((e as CustomEvent<Task>).detail);
      clearTimeout(timer);
      timer = setTimeout(() => setTask(null), 5000);
    };
    window.addEventListener(DELETED_EVENT, on);
    return () => { window.removeEventListener(DELETED_EVENT, on); clearTimeout(timer); };
  }, []);
  if (!task) return null;
  return (
    <div className="undo-bar" role="status">
      <span>Deleted “{task.title.length > 28 ? `${task.title.slice(0, 28)}…` : task.title}”</span>
      <button onClick={() => { restoreTask(uid, task); setTask(null); }}>Undo</button>
    </div>
  );
}

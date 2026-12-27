import { useEffect, useState } from "react";
import { User, onAuthStateChanged } from "firebase/auth";
import {
  FieldPath, arrayRemove, arrayUnion, collection, deleteDoc, doc, documentId, getDoc, getDocs, increment, onSnapshot, query, setDoc, updateDoc,
  where, writeBatch,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { BigGoal, Cycle, DEFAULT_SETTINGS, DayStat, Goal, Settings, Task, addDays, dayKey, goalProgress, isRepeating } from "./logic";

const tasksCol = (uid: string) => collection(db, "users", uid, "tasks");
const taskDoc = (uid: string, id: string) => doc(db, "users", uid, "tasks", id);
const settingsDoc = (uid: string) => doc(db, "users", uid, "meta", "settings");
const dayDoc = (uid: string, day: string) => doc(db, "users", uid, "days", day);
const goalsCol = (uid: string) => collection(db, "users", uid, "goals");
const goalDoc = (uid: string, id: string) => doc(db, "users", uid, "goals", id);

export function useUser(): User | null | undefined {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  return user;
}

/** Today's date key; rolls over at midnight. */
export function useToday(): string {
  const [today, setToday] = useState(dayKey(new Date()));
  useEffect(() => {
    const tick = () => setToday(dayKey(new Date()));
    const id = setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return today;
}

export interface Data {
  tasks: Task[];
  goals: Goal[];
  settings: Settings;
  stats: Record<string, DayStat>;
  /** True once the task list is trustworthy (loaded from the server, or a non-empty cache). */
  loaded: boolean;
  /** True once the day records have loaded (so check-in times aren't overwritten). */
  statsLoaded: boolean;
}

export function useData(uid: string): Data {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [stats, setStats] = useState<Record<string, DayStat>>({});
  const [goals, setGoals] = useState<Goal[]>([]);
  const [statsLoaded, setStatsLoaded] = useState(false);

  useEffect(() => {
    const u1 = onSnapshot(tasksCol(uid), { includeMetadataChanges: true }, (snap) => {
      setTasks(snap.docs.map((d) => ({ ...(d.data() as Omit<Task, "id">), id: d.id })));
      if (!snap.metadata.fromCache || !snap.empty) setLoaded(true);
    });
    const u2 = onSnapshot(settingsDoc(uid), (snap) =>
      setSettings({ ...DEFAULT_SETTINGS, ...(snap.data() as Partial<Settings> | undefined) }),
    );
    const u3 = onSnapshot(collection(db, "users", uid, "days"), (snap) => {
      const out: Record<string, DayStat> = {};
      snap.docs.forEach((d) => (out[d.id] = { ...(d.data() as DayStat), date: d.id }));
      setStats(out);
      setStatsLoaded(true);
    });
    const u4 = onSnapshot(goalsCol(uid), (snap) =>
      setGoals(snap.docs.map((d) => withGoalDefaults(d.data(), d.id))),
    );
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [uid]);

  return { tasks, goals, settings, stats, loaded, statsLoaded };
}

// Writes are not awaited by the UI: Firestore applies them to the local cache
// immediately (so the app works offline) and syncs in the background.

export function addTask(uid: string, p: { title: string; starred: boolean; repeatDays: number[] | null; date: string }, order: number) {
  const ref = doc(tasksCol(uid));
  const t: Omit<Task, "id"> = {
    title: p.title, starred: p.starred, repeatDays: p.repeatDays, date: p.date, order,
    done: false, doneDate: null, doneDates: [], createdAt: Date.now(),
  };
  return setDoc(ref, t);
}

export function setDone(uid: string, t: Task, day: string, done: boolean) {
  if (isRepeating(t)) {
    return updateDoc(taskDoc(uid, t.id), { doneDates: done ? arrayUnion(day) : arrayRemove(day) });
  }
  return updateDoc(taskDoc(uid, t.id), { done, doneDate: done ? day : null });
}

/** Mark done (or not done) by id (used by the notification "Done" button and the widget, before the list has loaded). */
export async function markDoneById(uid: string, id: string, day: string, done = true) {
  const snap = await getDoc(taskDoc(uid, id));
  if (snap.exists()) await setDone(uid, { ...(snap.data() as Task), id }, day, done);
}

export function updateTask(uid: string, id: string, patch: Partial<Omit<Task, "id">>) {
  return updateDoc(taskDoc(uid, id), patch);
}

export function deleteTask(uid: string, id: string) {
  return deleteDoc(taskDoc(uid, id));
}

/** Puts a deleted task back exactly as it was (Undo). */
export function restoreTask(uid: string, task: Task) {
  const { id, ...data } = task;
  return setDoc(taskDoc(uid, id), data);
}

/** Save a new order for a list of tasks (after drag and drop). */
export function saveOrder(uid: string, ids: string[]) {
  const b = writeBatch(db);
  ids.forEach((id, i) => b.update(taskDoc(uid, id), { order: i }));
  return b.commit();
}

export function saveSettings(uid: string, patch: Partial<Settings>) {
  return setDoc(settingsDoc(uid), patch, { merge: true });
}

export function saveDayStat(uid: string, s: Partial<DayStat> & { date: string }) {
  const { date, ...rest } = s;
  return setDoc(dayDoc(uid, date), rest, { merge: true });
}

/** Team check-in: "Post today's list". */
export function postList(uid: string, day: string) {
  return setDoc(dayDoc(uid, day), { checkInAt: Date.now() }, { merge: true });
}

// ---------- Weekly goals ----------

function withGoalDefaults(data: Record<string, unknown>, id: string): Goal {
  const defaults = { counts: {}, count: 0, doneWeek: null };
  return { ...defaults, ...(data as Partial<Goal>), id } as Goal;
}

export function addGoal(uid: string, p: { title: string; target: number; repeat: boolean; weekStart: string }, order: number) {
  const g: Omit<Goal, "id"> = {
    title: p.title, target: p.target, repeat: p.repeat, weekStart: p.weekStart,
    count: 0, doneWeek: null, counts: {}, order, createdAt: Date.now(),
  };
  return setDoc(doc(goalsCol(uid)), g);
}

/** Add (+1) or remove (-1) one unit of progress for this week. */
export function stepGoal(uid: string, g: Goal, week: string, by: 1 | -1) {
  const next = goalProgress(g, week) + by;
  if (next < 0) return Promise.resolve();
  if (g.repeat) return updateDoc(goalDoc(uid, g.id), new FieldPath("counts", week), increment(by));
  return updateDoc(goalDoc(uid, g.id), { count: increment(by), doneWeek: next >= g.target ? week : null });
}

/** +1 or -1 by id (used by the widget's taps, before the list has loaded). */
export async function stepGoalById(uid: string, id: string, week: string, by: 1 | -1 = 1) {
  const snap = await getDoc(goalDoc(uid, id));
  if (!snap.exists()) return;
  const g = withGoalDefaults(snap.data(), id);
  const p = goalProgress(g, week);
  if (by === 1 ? p < g.target : p > 0) await stepGoal(uid, g, week, by);
}

export function updateGoal(uid: string, id: string, patch: Partial<Omit<Goal, "id">>) {
  return updateDoc(goalDoc(uid, id), patch);
}

export function deleteGoal(uid: string, id: string) {
  return deleteDoc(goalDoc(uid, id));
}

/** Puts a deleted weekly goal back exactly as it was (Undo). */
export function restoreGoal(uid: string, goal: Goal) {
  const { id, ...data } = goal;
  return setDoc(goalDoc(uid, id), data);
}

// ---------- 12-week goals ----------

const cyclesCol = (uid: string) => collection(db, "users", uid, "cycles");
const bigGoalsCol = (uid: string) => collection(db, "users", uid, "bigGoals");

export function useTwelve(uid: string): { cycles: Cycle[]; bigGoals: BigGoal[]; loaded: boolean } {
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [bigGoals, setBigGoals] = useState<BigGoal[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const a = onSnapshot(cyclesCol(uid), (s) => {
      setCycles(s.docs.map((d) => ({ ...(d.data() as Omit<Cycle, "id">), id: d.id })).sort((x, y) => x.start.localeCompare(y.start)));
      setLoaded(true);
    }, () => setLoaded(true));
    const b = onSnapshot(bigGoalsCol(uid), (s) =>
      setBigGoals(s.docs.map((d) => ({ steps: [], why: "", ...(d.data() as Partial<BigGoal>), id: d.id } as BigGoal)).sort((x, y) => x.order - y.order || x.createdAt - y.createdAt)), () => {});
    return () => { a(); b(); };
  }, [uid]);
  return { cycles, bigGoals, loaded };
}

/** Starts 12 weeks on the given Monday, optionally carrying unfinished goals over (progress kept). */
export async function startCycle(uid: string, start: string, carry: BigGoal[] = []) {
  const ref = doc(cyclesCol(uid));
  const b = writeBatch(db);
  b.set(ref, { start, createdAt: Date.now() });
  carry.forEach((g, i) => {
    const { id: _id, ...rest } = g;
    b.set(doc(bigGoalsCol(uid)), { ...rest, cycleId: ref.id, order: i, createdAt: Date.now() + i });
  });
  await b.commit();
  return ref.id;
}

/** Moves 12 weeks to a new start (the team's), keeping goals and progress; weekly actions run to the new end. */
export async function moveCycle(uid: string, c: Cycle, start: string) {
  // Read the goals here rather than use what's on screen, which may not have loaded yet.
  const [bigs, goals] = await Promise.all([getDocs(query(bigGoalsCol(uid), where("cycleId", "==", c.id))), getDocs(goalsCol(uid))]);
  const ids = new Set(bigs.docs.map((d) => d.id));
  const end = addDays(start, 12 * 7 - 7);
  const b = writeBatch(db);
  b.update(doc(cyclesCol(uid), c.id), { start, movedFrom: c.movedFrom ?? c.start });
  goals.docs.forEach((d) => {
    const g = d.data() as Goal;
    if (g.bigGoalId && ids.has(g.bigGoalId) && g.endWeek && !g.assignedBy) b.update(d.ref, { endWeek: end });
  });
  await b.commit();
}

export function dismissMoved(uid: string, c: Cycle) {
  return updateDoc(doc(cyclesCol(uid), c.id), { movedFrom: null });
}

export function addBigGoal(uid: string, g: Omit<BigGoal, "id" | "createdAt">) {
  return setDoc(doc(bigGoalsCol(uid)), { ...g, createdAt: Date.now() });
}

export function updateBigGoal(uid: string, id: string, patch: Partial<Omit<BigGoal, "id">>) {
  return updateDoc(doc(bigGoalsCol(uid), id), patch);
}

/** Deletes a 12-week goal and its weekly actions. */
export async function deleteBigGoal(uid: string, id: string, goals: Goal[]) {
  await Promise.all(goals.filter((g) => g.bigGoalId === id).map((g) => deleteDoc(goalDoc(uid, g.id))));
  await deleteDoc(doc(bigGoalsCol(uid), id));
}

/** A weekly action: a weekly goal that repeats every week until the 12 weeks end. */
export function addWeeklyAction(uid: string, p: { title: string; target: number; bigGoal: BigGoal; fromWeek: string; endWeek: string }, order: number) {
  const g: Omit<Goal, "id"> = {
    title: p.title, target: p.target, repeat: true, weekStart: p.fromWeek, endWeek: p.endWeek,
    bigGoalId: p.bigGoal.id, bigGoalTitle: p.bigGoal.title,
    count: 0, doneWeek: null, counts: {}, order, createdAt: Date.now(),
  };
  return setDoc(doc(goalsCol(uid)), g);
}

/** One member's days for a week, and their weekly goals (for a leader's weekly report). */
export async function loadMemberWeek(uid: string, week: string): Promise<{ stats: Record<string, DayStat>; goals: Goal[] }> {
  const [days, goals] = await Promise.all([
    getDocs(query(collection(db, "users", uid, "days"), where(documentId(), ">=", week), where(documentId(), "<=", addDays(week, 6)))),
    getDocs(goalsCol(uid)),
  ]);
  const stats: Record<string, DayStat> = {};
  days.docs.forEach((d) => (stats[d.id] = { ...(d.data() as DayStat), date: d.id }));
  return { stats, goals: goals.docs.map((d) => withGoalDefaults(d.data(), d.id)) };
}

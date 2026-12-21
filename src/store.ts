import { useEffect, useState } from "react";
import { User, onAuthStateChanged } from "firebase/auth";
import {
  arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, onSnapshot, setDoc, updateDoc, writeBatch,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { DEFAULT_SETTINGS, DayStat, Settings, Task, dayKey, isRepeating } from "./logic";

const tasksCol = (uid: string) => collection(db, "users", uid, "tasks");
const taskDoc = (uid: string, id: string) => doc(db, "users", uid, "tasks", id);
const settingsDoc = (uid: string) => doc(db, "users", uid, "meta", "settings");
const dayDoc = (uid: string, day: string) => doc(db, "users", uid, "days", day);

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
  settings: Settings;
  stats: Record<string, DayStat>;
  /** True once the task list is trustworthy (loaded from the server, or a non-empty cache). */
  loaded: boolean;
}

export function useData(uid: string): Data {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [stats, setStats] = useState<Record<string, DayStat>>({});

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
    });
    return () => {
      u1();
      u2();
      u3();
    };
  }, [uid]);

  return { tasks, settings, stats, loaded };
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

/** Mark done by id (used by the notification "Done" button, before the list has loaded). */
export async function markDoneById(uid: string, id: string, day: string) {
  const snap = await getDoc(taskDoc(uid, id));
  if (snap.exists()) await setDone(uid, { ...(snap.data() as Task), id }, day, true);
}

export function updateTask(uid: string, id: string, patch: Partial<Omit<Task, "id">>) {
  return updateDoc(taskDoc(uid, id), patch);
}

export function deleteTask(uid: string, id: string) {
  return deleteDoc(taskDoc(uid, id));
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

export function saveDayStat(uid: string, s: DayStat) {
  return setDoc(dayDoc(uid, s.date), { total: s.total, done: s.done });
}

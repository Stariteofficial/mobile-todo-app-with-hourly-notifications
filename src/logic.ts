// Pure logic: no Firebase, no DOM. Everything here is unit-tested.

export interface Task {
  id: string;
  title: string;
  starred: boolean;
  order: number;
  /** YYYY-MM-DD: the day a one-off task was planned for, or a repeating task's first day. */
  date: string;
  /** null for one-off tasks; weekdays (0 = Sunday ... 6 = Saturday) for repeating tasks. */
  repeatDays: number[] | null;
  /** One-off tasks: whether it is done, and on which day. */
  done: boolean;
  doneDate: string | null;
  /** Repeating tasks: the days it was done on. */
  doneDates: string[];
  createdAt: number;
  /** Assigned by a team leader: the assignment's id, who sent it and the label members see ("Office 1 Team Leader"). */
  assignedBy?: string;
  fromLabel?: string;
  teamId?: string;
}

export interface Settings {
  remindersOn: boolean;
  /** Hours 0-23. Reminders are silent from quietStart (inclusive) to quietEnd (exclusive). */
  quietStart: number;
  quietEnd: number;
  /** ms timestamp: no reminders before this (the "Snooze 1h" button). */
  pausedUntil: number;
  /** Sunday 6 PM reminder when weekly goals are left. */
  weeklyNudge: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  remindersOn: true,
  quietStart: 22,
  quietEnd: 8,
  pausedUntil: 0,
  weeklyNudge: true,
};

export interface DayStat {
  date: string;
  total: number;
  done: number;
  /** Team members: when they posted the day's list (check-in) and when everything got done (check-out). */
  checkInAt?: number | null;
  checkOutAt?: number | null;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, n: number): string {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86400000);
}

export function isRepeating(t: Task): boolean {
  return !!t.repeatDays && t.repeatDays.length > 0;
}

/** Is the task on the list for this day? */
export function isOnDay(t: Task, day: string): boolean {
  if (isRepeating(t)) {
    return t.date <= day && t.repeatDays!.includes(parseDay(day).getDay());
  }
  // One-off: shows from its planned day until done (carry-over), and on the day it was done.
  if (t.done) return t.doneDate === day;
  return t.date <= day;
}

export function isDoneOn(t: Task, day: string): boolean {
  return isRepeating(t) ? t.doneDates.includes(day) : t.done && t.doneDate === day;
}

/** Days a one-off task has been carried over (0 if it isn't). */
export function carriedDays(t: Task, day: string): number {
  if (isRepeating(t) || t.done) return 0;
  return Math.max(0, daysBetween(t.date, day));
}

export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort(
    (a, b) => Number(b.starred) - Number(a.starred) || a.order - b.order || a.createdAt - b.createdAt,
  );
}

export interface DayView {
  starred: Task[];
  normal: Task[];
  done: Task[];
  total: number;
  doneCount: number;
}

export function dayView(tasks: Task[], day: string): DayView {
  const on = sortTasks(tasks.filter((t) => isOnDay(t, day)));
  const active = on.filter((t) => !isDoneOn(t, day));
  const done = on.filter((t) => isDoneOn(t, day));
  return {
    starred: active.filter((t) => t.starred),
    normal: active.filter((t) => !t.starred),
    done,
    total: on.length,
    doneCount: done.length,
  };
}

/** Active (not done) tasks on a day, starred first. */
export function activeOn(tasks: Task[], day: string): Task[] {
  return sortTasks(tasks.filter((t) => isOnDay(t, day) && !isDoneOn(t, day)));
}

export function isQuietHour(hour: number, s: Settings): boolean {
  if (s.quietStart === s.quietEnd) return false;
  return s.quietStart < s.quietEnd
    ? hour >= s.quietStart && hour < s.quietEnd
    : hour >= s.quietStart || hour < s.quietEnd;
}

export interface ReminderSlot {
  at: Date;
  tasks: Task[];
}

/**
 * The next hourly reminders (on the hour), skipping quiet hours, paused time
 * and hours with nothing left to do. Assumes nothing changes in between;
 * the apps recompute this whenever the list changes or the app opens.
 */
export function upcomingReminders(tasks: Task[], s: Settings, now: Date, count: number): ReminderSlot[] {
  if (!s.remindersOn) return [];
  const out: ReminderSlot[] = [];
  const at = new Date(now);
  at.setMinutes(0, 0, 0);
  for (let i = 0; i < 24 * 3 && out.length < count; i++) {
    at.setHours(at.getHours() + 1);
    if (at.getTime() < s.pausedUntil) continue;
    if (isQuietHour(at.getHours(), s)) continue;
    const active = activeOn(tasks, dayKey(at));
    if (active.length) out.push({ at: new Date(at), tasks: active });
  }
  return out;
}

export function reminderText(slot: ReminderSlot): { title: string; body: string } {
  // The first task is the one the notification's "Done" button completes.
  const [first, ...rest] = slot.tasks;
  const names = rest.slice(0, 4).map((t) => (t.starred ? "★ " : "") + t.title);
  const more = rest.length > 4 ? ` +${rest.length - 4} more` : "";
  return {
    title: `Next up: ${first.starred ? "★ " : ""}${first.title}`,
    body: rest.length ? `${rest.length} more today: ${names.join(" · ")}${more}` : "Last task for today!",
  };
}

/**
 * Current streak: consecutive days where everything on the list got done.
 * Today counts if it's already complete; otherwise counting starts yesterday.
 * Days with an empty list neither break nor extend a streak; a day with no
 * record (app never opened) breaks it.
 */
export function streaks(stats: Record<string, DayStat>, today: string): { current: number; best: number } {
  const complete = (s?: DayStat) => !!s && s.total > 0 && s.done >= s.total;
  const empty = (s?: DayStat) => !!s && s.total === 0;

  let current = 0;
  let day = complete(stats[today]) ? today : addDays(today, -1);
  for (let i = 0; i < 3650; i++, day = addDays(day, -1)) {
    const s = stats[day];
    if (complete(s)) current++;
    else if (!empty(s)) break;
  }

  let best = 0;
  let run = 0;
  const days = Object.keys(stats).sort();
  if (days.length) {
    for (let d = days[0]; d <= today; d = addDays(d, 1)) {
      const s = stats[d];
      if (complete(s)) best = Math.max(best, ++run);
      else if (!empty(s)) run = 0;
    }
  }
  return { current, best: Math.max(best, current) };
}

/** What got done on a day (for the History view). */
export function completedOn(tasks: Task[], day: string): Task[] {
  return sortTasks(tasks.filter((t) => isDoneOn(t, day)));
}

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function repeatLabel(days: number[] | null): string {
  if (!days || !days.length) return "";
  const s = [...days].sort().join(",");
  if (s === "0,1,2,3,4,5,6") return "Every day";
  if (s === "1,2,3,4,5") return "Weekdays";
  if (s === "0,6") return "Weekends";
  return [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WEEKDAYS[d]).join(", ");
}

// ---------- Weekly goals ----------

export interface Goal {
  id: string;
  title: string;
  /** How many times this week (1 = a one-off "do it" goal). */
  target: number;
  /** Monday (YYYY-MM-DD) of the first week the goal is for. */
  weekStart: string;
  /** Repeats every week (progress is kept per week in `counts`). */
  repeat: boolean;
  /** One-off goals: progress, and the week it was completed in. */
  count: number;
  doneWeek: string | null;
  /** Repeating goals: progress per week. */
  counts: Record<string, number>;
  order: number;
  createdAt: number;
  assignedBy?: string;
  fromLabel?: string;
  teamId?: string;
}

/** Monday of the week containing this day. */
export function weekOf(day: string): string {
  const d = parseDay(day);
  return addDays(day, -((d.getDay() + 6) % 7));
}

export function goalProgress(g: Goal, week: string): number {
  return g.repeat ? g.counts?.[week] ?? 0 : g.count;
}

export function isGoalDone(g: Goal, week: string): boolean {
  return g.repeat ? goalProgress(g, week) >= g.target : g.doneWeek === week || (g.doneWeek === null && g.count >= g.target);
}

/** Is the goal on this week's list? Unfinished one-off goals carry over to later weeks. */
export function isGoalInWeek(g: Goal, week: string): boolean {
  if (g.weekStart > week) return false;
  if (g.repeat) return true;
  return g.doneWeek === null || g.doneWeek === week;
}

/** Weeks a one-off goal has been carried over (0 if it isn't). */
export function goalCarriedWeeks(g: Goal, week: string): number {
  if (g.repeat || g.doneWeek) return 0;
  return Math.max(0, Math.round(daysBetween(g.weekStart, week) / 7));
}

export function sortGoals(goals: Goal[]): Goal[] {
  return [...goals].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
}

export interface WeekView {
  active: Goal[];
  done: Goal[];
  total: number;
  doneCount: number;
}

export function weekView(goals: Goal[], week: string): WeekView {
  const on = sortGoals(goals.filter((g) => isGoalInWeek(g, week)));
  const done = on.filter((g) => isGoalDone(g, week));
  return { active: on.filter((g) => !isGoalDone(g, week)), done, total: on.length, doneCount: done.length };
}

/** For History: what each past week looked like. One-off goals count in every week they were open. */
export function weekSummary(goals: Goal[], week: string): { total: number; done: Goal[] } {
  const on = goals.filter((g) =>
    g.weekStart <= week && (g.repeat || g.doneWeek === null || g.doneWeek >= week));
  return { total: on.length, done: sortGoals(on.filter((g) => (g.repeat ? (g.counts?.[week] ?? 0) >= g.target : g.doneWeek === week))) };
}

export function weekLabel(week: string): string {
  const a = parseDay(week), b = parseDay(addDays(week, 6));
  const f = (d: Date, withMonth: boolean) => d.toLocaleDateString(undefined, withMonth ? { month: "short", day: "numeric" } : { day: "numeric" });
  return `${f(a, true)} – ${f(b, a.getMonth() !== b.getMonth())}`;
}

/** Next Sunday 6 PM nudge for unfinished weekly goals (null if none due). */
export function weeklyNudge(goals: Goal[], s: Settings, now: Date): { at: Date; left: number } | null {
  if (!s.remindersOn || !s.weeklyNudge) return null;
  const at = new Date(now);
  at.setHours(18, 0, 0, 0);
  at.setDate(at.getDate() + ((7 - at.getDay()) % 7)); // this or next Sunday
  if (at <= now) at.setDate(at.getDate() + 7);
  const week = weekOf(dayKey(at));
  const left = weekView(goals, week).active.length;
  return left > 0 ? { at, left } : null;
}

// ---------- Team check-in and check-out ----------

/** "12:00" → minutes after midnight. */
export const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};

/** A time of day like "12 PM" or "11:30 AM". */
export function clockLabel(at: Date | number): string {
  const d = new Date(at);
  return d.toLocaleTimeString([], d.getMinutes() ? { hour: "numeric", minute: "2-digit" } : { hour: "numeric" });
}

export function deadlineLabel(hhmm: string): string {
  const m = minutesOf(hhmm);
  return clockLabel(new Date(2000, 0, 1, Math.floor(m / 60), m % 60));
}

/** Was this check-in at or after the deadline on its day? ("by 12 PM" means before 12:00.) */
export function isLate(checkInAt: number, deadline: string): boolean {
  const d = new Date(checkInAt);
  return d.getHours() * 60 + d.getMinutes() >= minutesOf(deadline);
}

/**
 * The automatic part of check-in and check-out, given today's totals and what's saved.
 * Returns the fields to save, or null if nothing changes.
 * - Everything done → checked out (and checked in too, if they never posted).
 * - A task added after checking out → back to checked in.
 */
export function autoCheck(saved: DayStat | undefined, total: number, done: number, now: number):
  Partial<Pick<DayStat, "checkInAt" | "checkOutAt">> | null {
  const inAt = saved?.checkInAt ?? null;
  const outAt = saved?.checkOutAt ?? null;
  const allDone = total > 0 && done >= total;
  if (allDone && !outAt) return inAt ? { checkOutAt: now } : { checkInAt: now, checkOutAt: now };
  if (!allDone && outAt) return { checkOutAt: null };
  return null;
}

export type CheckState = "free" | "none" | "in" | "late" | "out" | "empty";

export interface MemberStatus {
  /** The day these numbers are for. */
  day: string;
  officeId: string | null;
  total: number;
  done: number;
  checkInAt: number | null;
  checkOutAt: number | null;
  /** The last day they checked in, or null if never. */
  lastCheckInDay: string | null;
  streak: number;
  goalsTotal: number;
  goalsDone: number;
  updatedAt: number;
}

export const FREE_DAY_NUMBER: Record<string, number | null> = { sat: 6, sun: 0, none: null };

export const isFreeDay = (day: string, freeDay: string) => parseDay(day).getDay() === FREE_DAY_NUMBER[freeDay];

/** A member's check-in state today, for the dashboard. */
export function checkState(s: MemberStatus | undefined, today: string, deadline: string, freeDay: string): CheckState {
  const fresh = s && s.day === today;
  if (fresh && s.checkOutAt) return "out";
  if (fresh && s.checkInAt) return isLate(s.checkInAt, deadline) ? "late" : "in";
  if (isFreeDay(today, freeDay)) return "free";
  return "none";
}

/**
 * Working days in a row, up to yesterday, with no check-in (free days don't count).
 * Counting starts after their last check-in, or the day they joined.
 */
export function missedRun(lastCheckInDay: string | null, joinedDay: string, today: string, freeDay: string): number {
  const from = lastCheckInDay && lastCheckInDay >= joinedDay ? addDays(lastCheckInDay, 1) : joinedDay;
  let n = 0;
  for (let d = from; d < today && n < 366; d = addDays(d, 1)) if (!isFreeDay(d, freeDay)) n++;
  return n;
}

/** The last day with a check-in, from the saved days. */
export function lastCheckIn(stats: Record<string, DayStat>): string | null {
  let last: string | null = null;
  for (const [d, s] of Object.entries(stats)) if (s.checkInAt && (!last || d > last)) last = d;
  return last;
}

/** The next check-in reminders (an hour before the deadline), on working days without a check-in. */
export function checkInReminders(now: Date, deadline: string, freeDay: string, checkedInToday: boolean, count = 3): Date[] {
  const m = minutesOf(deadline) - 60;
  const out: Date[] = [];
  for (let i = 0; i < 8 && out.length < count; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, Math.floor(m / 60), m % 60);
    if (at <= now) continue;
    const day = dayKey(at);
    if (isFreeDay(day, freeDay)) continue;
    if (i === 0 && checkedInToday) continue;
    out.push(at);
  }
  return out;
}

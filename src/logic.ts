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
  /** Who sent it (their user id). */
  by?: string;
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
  /** Friday 5:30 PM reminder when weekly goals are left (missing = on). */
  fridayNudge?: boolean;
  /** Team members: one "finish your list" reminder a day at this time ("HH:MM"), if not checked out yet. */
  checkOutReminder: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  remindersOn: true,
  quietStart: 22,
  quietEnd: 8,
  pausedUntil: 0,
  weeklyNudge: true,
  fridayNudge: true,
  checkOutReminder: "17:00",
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
  /** Who sent it (their user id). */
  by?: string;
  fromLabel?: string;
  teamId?: string;
  /** A weekly action of a 12-week goal: which goal, and the last week (Monday) it repeats in. */
  bigGoalId?: string;
  bigGoalTitle?: string;
  endWeek?: string;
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
  if (g.endWeek && week > g.endWeek) return false;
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
    g.weekStart <= week && !(g.endWeek && week > g.endWeek) && (g.repeat || g.doneWeek === null || g.doneWeek >= week));
  return { total: on.length, done: sortGoals(on.filter((g) => (g.repeat ? (g.counts?.[week] ?? 0) >= g.target : g.doneWeek === week))) };
}

export function weekLabel(week: string): string {
  const a = parseDay(week), b = parseDay(addDays(week, 6));
  const f = (d: Date, withMonth: boolean) => d.toLocaleDateString(undefined, withMonth ? { month: "short", day: "numeric" } : { day: "numeric" });
  return `${f(a, true)} – ${f(b, a.getMonth() !== b.getMonth())}`;
}

/** Next Sunday 6 PM nudge for unfinished weekly goals (null if none due). */
export function weeklyNudge(goals: Goal[], s: Settings, now: Date): { at: Date; left: number } | null {
  return weeklyNudges(goals, s, now).find((n) => n.kind === "sunday") ?? null;
}

/** The next Friday 5:30 PM and Sunday 6 PM reminders, for the ones that are on and have weekly goals left. */
export function weeklyNudges(goals: Goal[], s: Settings, now: Date): { at: Date; left: number; kind: "friday" | "sunday" }[] {
  if (!s.remindersOn) return [];
  const next = (day: number, h: number, m: number) => {
    const at = new Date(now);
    at.setHours(h, m, 0, 0);
    at.setDate(at.getDate() + ((day - at.getDay() + 7) % 7));
    if (at <= now) at.setDate(at.getDate() + 7);
    return at;
  };
  const out: { at: Date; left: number; kind: "friday" | "sunday" }[] = [];
  if (s.fridayNudge !== false) out.push({ at: next(5, 17, 30), left: 0, kind: "friday" });
  if (s.weeklyNudge) out.push({ at: next(0, 18, 0), left: 0, kind: "sunday" });
  return out
    .map((n) => ({ ...n, left: weekView(goals, weekOf(dayKey(n.at))).active.length }))
    .filter((n) => n.left > 0)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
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
  /** On-time check-ins this week, out of the working days so far. */
  onTimeWeek?: number;
  workDaysWeek?: number;
  badges?: string[];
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

// ---------- Team streaks, on-time check-ins and badges ----------

export interface TeamStreak {
  current: number;
  best: number;
  /** Days covered by the weekly streak freeze. */
  freezes: string[];
  /** Working days that count as missed (no check-out and no freeze). */
  missed: string[];
}

/**
 * Streaks for team members: consecutive check-outs. Free days and days with no tasks don't count either
 * way. One missed working day per week (Monday to Sunday) is covered by a freeze; a second one breaks
 * the streak. Today only counts once it's checked out. Counted from the day they joined.
 */
export function teamStreak(stats: Record<string, DayStat>, today: string, freeDay: string, joinedDay: string): TeamStreak {
  const start = joinedDay > addDays(today, -400) ? joinedDay : addDays(today, -400);
  let run = 0, best = 0;
  const freezes: string[] = [], missed: string[] = [];
  const frozenWeeks = new Set<string>();
  for (let d = start; d <= today; d = addDays(d, 1)) {
    const s = stats[d];
    if (s?.checkOutAt) {
      best = Math.max(best, ++run);
    } else if (d === today || isFreeDay(d, freeDay) || (s && s.total === 0)) {
      // in progress, free day, or nothing to do: neither way
    } else if (!frozenWeeks.has(weekOf(d))) {
      frozenWeeks.add(weekOf(d));
      freezes.push(d);
    } else {
      missed.push(d);
      run = 0;
    }
  }
  return { current: run, best, freezes, missed };
}

/** On-time check-ins this week, out of the working days so far (today counts once it's checked in or past the deadline). */
export function onTimeThisWeek(stats: Record<string, DayStat>, today: string, freeDay: string, deadline: string, joinedDay: string, now = new Date()) {
  let onTime = 0, days = 0;
  for (let d = weekOf(today); d <= today; d = addDays(d, 1)) {
    if (d < joinedDay || isFreeDay(d, freeDay)) continue;
    const s = stats[d];
    if (d === today && !s?.checkInAt && !isLate(now.getTime(), deadline)) continue;
    days++;
    if (s?.checkInAt && !isLate(s.checkInAt, deadline)) onTime++;
  }
  return { onTime, days };
}

export interface Badge { id: string; emoji: string; name: string; how: string }

export const BADGES: Badge[] = [
  { id: "first", emoji: "🌱", name: "First check-out", how: "Finish all your tasks for a day" },
  { id: "week", emoji: "📅", name: "First week", how: "Check out on every working day of a week" },
  { id: "streak5", emoji: "🔥", name: "5-day streak", how: "5 check-outs in a row" },
  { id: "streak10", emoji: "⚡", name: "10-day streak", how: "10 check-outs in a row" },
  { id: "streak30", emoji: "🏆", name: "30-day consistency", how: "30 check-outs in a row" },
  { id: "tasks100", emoji: "💯", name: "100 tasks", how: "Complete 100 tasks in total" },
  { id: "goals", emoji: "🎯", name: "Weekly goal achiever", how: "Finish all your weekly goals in a week" },
  { id: "comeback", emoji: "💪", name: "Comeback", how: "Check out again the day after missing one" },
];

export function tasksCompleted(tasks: Task[]): number {
  return tasks.reduce((n, t) => n + (isRepeating(t) ? t.doneDates.length : t.done ? 1 : 0), 0);
}

/** The badges a team member has earned, from their history. */
export function earnedBadges(p: {
  stats: Record<string, DayStat>; tasks: Task[]; goals: Goal[]; today: string; freeDay: string; joinedDay: string; streak: TeamStreak;
}): string[] {
  const { stats, today, freeDay, joinedDay, streak } = p;
  const out = new Set<string>();
  const outDays = Object.keys(stats).filter((d) => d >= joinedDay && stats[d].checkOutAt).sort();
  if (outDays.length) out.add("first");
  if (streak.best >= 5) out.add("streak5");
  if (streak.best >= 10) out.add("streak10");
  if (streak.best >= 30) out.add("streak30");
  if (tasksCompleted(p.tasks) >= 100) out.add("tasks100");
  // A full week: every working day of a Monday-to-Sunday week checked out (the week must be over, or done).
  for (let w = weekOf(joinedDay) < joinedDay ? addDays(weekOf(joinedDay), 7) : weekOf(joinedDay); w <= today; w = addDays(w, 7)) {
    let ok = true, any = false;
    for (let i = 0; i < 7 && ok; i++) {
      const d = addDays(w, i);
      if (isFreeDay(d, freeDay)) continue;
      if (stats[d]?.checkOutAt) any = true;
      else ok = false;
    }
    if (ok && any) { out.add("week"); break; }
  }
  // Weekly goals: a week since joining with goals, all done.
  for (let w = weekOf(joinedDay); w <= weekOf(today); w = addDays(w, 7)) {
    const s = weekSummary(p.goals, w);
    if (s.total > 0 && s.done.length >= s.total) { out.add("goals"); break; }
  }
  // Comeback: a check-out on the working day after a missed one.
  const missed = new Set(streak.missed.concat(streak.freezes));
  for (const d of outDays) {
    let prev = addDays(d, -1);
    while (isFreeDay(prev, freeDay) || (stats[prev] && stats[prev].total === 0 && !stats[prev].checkOutAt)) prev = addDays(prev, -1);
    if (missed.has(prev)) { out.add("comeback"); break; }
  }
  return BADGES.map((b) => b.id).filter((id) => out.has(id));
}

// ---------- 12-week goals ----------

export interface Cycle {
  id: string;
  /** Monday the 12 weeks start. */
  start: string;
  createdAt: number;
  /** Set when the start was moved to the team's date: the old start, until the note is dismissed. */
  movedFrom?: string | null;
}

export interface BigGoal {
  id: string;
  cycleId: string;
  title: string;
  why: string;
  mode: "number" | "steps";
  target: number;
  /** By number: what's counted ("clients"). */
  unit?: string;
  current: number;
  steps: { id: string; title: string; done: boolean }[];
  order: number;
  createdAt: number;
}

export const CYCLE_WEEKS = 12;
export const MAX_BIG_GOALS = 5;

export const cycleEnd = (c: Cycle) => addDays(c.start, CYCLE_WEEKS * 7 - 1);
/** Week number 1..12 (13+ once it's over). */
export const cycleWeek = (c: Cycle, today: string) => Math.floor(daysBetween(c.start, today) / 7) + 1;
/** How much of the 12 weeks has passed, 0..1 (counting today). */
export const cycleElapsed = (c: Cycle, today: string) => Math.min(1, Math.max(0, (daysBetween(c.start, today) + 1) / (CYCLE_WEEKS * 7)));
export const cycleOver = (c: Cycle, today: string) => today > cycleEnd(c);

/** The team's official first 12-week start, until the owner picks another Monday. */
export const DEFAULT_TEAM_START = "2027-01-04";
/** The start of the team's 12 weeks that today falls in (or the first start, if that's still ahead). */
export function teamCycleStart(anchor: string, today: string): string {
  if (today < anchor) return anchor;
  return addDays(anchor, Math.floor(daysBetween(anchor, today) / (CYCLE_WEEKS * 7)) * CYCLE_WEEKS * 7);
}
/** The team's next few starts after the given one. */
export const nextStarts = (start: string, n: number) => Array.from({ length: n }, (_, i) => addDays(start, (i + 1) * CYCLE_WEEKS * 7));

export function bigProgress(g: BigGoal): number {
  if (g.mode === "number") return g.target > 0 ? Math.min(1, g.current / g.target) : 0;
  return g.steps.length ? g.steps.filter((s) => s.done).length / g.steps.length : 0;
}

export type Track = "on" | "slight" | "behind" | "done";

/** On track if progress keeps up with time; slightly behind within 70% of it; otherwise behind. */
export function trackOf(progress: number, elapsed: number): Track {
  if (progress >= 1) return "done";
  if (progress >= elapsed) return "on";
  if (progress >= elapsed * 0.7) return "slight";
  return "behind";
}

/** One day of a team member's check-in history, as text: "✅ In 8:42 AM · 🏁 Out 5:10 PM", "🧊 Freeze used", … */
export function teamDayText(d: string, s: DayStat | undefined, p: { today: string; freeDay: string; deadline: string; streak: TeamStreak }): string {
  const parts: string[] = [];
  if (s?.checkInAt) parts.push(`${isLate(s.checkInAt, p.deadline) ? "🟠 Late" : "✅ In"} ${clockLabel(s.checkInAt)}`);
  if (s?.checkOutAt) parts.push(`🏁 Out ${clockLabel(s.checkOutAt)}`);
  if (s?.checkInAt && !s.checkOutAt && d !== p.today && !isFreeDay(d, p.freeDay)) {
    parts.push(p.streak.freezes.includes(d) ? "🧊 Freeze used" : "not finished");
  }
  if (parts.length) return parts.join(" · ");
  if (isFreeDay(d, p.freeDay)) return "🌴 Free day";
  if (d === p.today) return "⏳ Not checked in yet";
  if (s && s.total === 0) return "Nothing planned";
  if (p.streak.freezes.includes(d)) return "🧊 Freeze used";
  return "❌ Missed";
}

// ---------- Birthdays ----------

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** The day a "MM-DD" birthday falls on in a given year (29 Feb → 28 Feb in other years). */
export function birthdayIn(b: string, year: number): string {
  const [m, d] = b.split("-").map(Number);
  const day = m === 2 && d === 29 && !isLeap(year) ? 28 : d;
  return `${year}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function isBirthday(b: string | null | undefined, day: string): boolean {
  return !!b && birthdayIn(b, Number(day.slice(0, 4))) === day;
}

/** The next birthday on or after this day. */
export function nextBirthday(b: string, from: string): string {
  const y = Number(from.slice(0, 4));
  const thisYear = birthdayIn(b, y);
  return thisYear >= from ? thisYear : birthdayIn(b, y + 1);
}

/** Birthdays in the next `days` days (tomorrow onwards), soonest first. */
export function upcomingBirthdays<T extends { birthday: string | null }>(people: T[], today: string, days = 7): { person: T; day: string }[] {
  const end = addDays(today, days);
  return people
    .filter((p) => p.birthday)
    .map((p) => ({ person: p, day: nextBirthday(p.birthday!, addDays(today, 1)) }))
    .filter((x) => x.day <= end)
    .sort((a, b) => a.day.localeCompare(b.day));
}

// ---------- Weekly leaderboard ----------

export interface BoardEntry {
  uid: string;
  name: string;
  officeId: string | null;
  /** Monday of the week these numbers are for. */
  week: string;
  outs: number;
  days: number;
  onTime: number;
  goalsDone: number;
}

/** Check-outs this week, out of the working days so far (today counts once it's checked out). */
export function outsThisWeek(stats: Record<string, DayStat>, today: string, freeDay: string, joinedDay: string) {
  let outs = 0, days = 0;
  for (let d = weekOf(today); d <= today; d = addDays(d, 1)) {
    if (d < joinedDay || isFreeDay(d, freeDay)) continue;
    const s = stats[d];
    if (d === today && !s?.checkOutAt) continue;
    if (s && s.total === 0 && !s.checkOutAt) continue;
    days++;
    if (s?.checkOutAt) outs++;
  }
  return { outs, days };
}

/** Ranks by consistency (check-outs ÷ working days), then on-time check-ins, then weekly goals done. */
export function rankBoard(entries: BoardEntry[], week: string): BoardEntry[] {
  const rate = (e: BoardEntry) => (e.days ? e.outs / e.days : 0);
  const onRate = (e: BoardEntry) => (e.days ? e.onTime / e.days : 0);
  return entries
    .filter((e) => e.week === week)
    .sort((a, b) => rate(b) - rate(a) || onRate(b) - onRate(a) || b.goalsDone - a.goalsDone || b.outs - a.outs || a.name.localeCompare(b.name));
}

// ---------- Calendar links ----------

/** A Google Calendar "add event" link: all-day, or at a time ("14:30") for an hour. */
export function calendarLink(title: string, day: string, time?: string | null, details = ""): string {
  const compact = day.replace(/-/g, "");
  let dates: string;
  if (time) {
    const [h, m] = time.split(":").map(Number);
    const start = new Date(parseDay(day)); start.setHours(h, m, 0, 0);
    const end = new Date(start.getTime() + 3600_000);
    const f = (d: Date) => `${dayKey(d).replace(/-/g, "")}T${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}00`;
    dates = `${f(start)}/${f(end)}`;
  } else {
    dates = `${compact}/${addDays(day, 1).replace(/-/g, "")}`;
  }
  const q = new URLSearchParams({ action: "TEMPLATE", text: title, dates, details });
  return `https://calendar.google.com/calendar/render?${q}`;
}

// ---------- Weekly report ----------

export interface WeekNumbers {
  workDays: number;
  checkIns: number;
  onTime: number;
  late: number;
  checkOuts: number;
  missed: number;
  tasksDone: number;
  tasksTotal: number;
  goalsDone: number;
  goalsTotal: number;
}

/** One member's week (Monday to Sunday), up to today. Free days and days before joining don't count. */
export function weekNumbers(p: { stats: Record<string, DayStat>; goals: Goal[]; week: string; today: string; freeDay: string; joinedDay: string; deadline: string }): WeekNumbers {
  const n: WeekNumbers = { workDays: 0, checkIns: 0, onTime: 0, late: 0, checkOuts: 0, missed: 0, tasksDone: 0, tasksTotal: 0, goalsDone: 0, goalsTotal: 0 };
  for (let i = 0; i < 7; i++) {
    const d = addDays(p.week, i);
    if (d > p.today || d < p.joinedDay || isFreeDay(d, p.freeDay)) continue;
    const s = p.stats[d];
    if (d === p.today && !s?.checkInAt) continue; // today: only once they've checked in
    n.workDays++;
    if (s?.checkInAt) { n.checkIns++; if (isLate(s.checkInAt, p.deadline)) n.late++; else n.onTime++; }
    if (s?.checkOutAt) n.checkOuts++;
    else if (d !== p.today) n.missed++;
    n.tasksDone += s?.done ?? 0;
    n.tasksTotal += s?.total ?? 0;
  }
  if (p.joinedDay <= addDays(p.week, 6)) {
    const g = weekSummary(p.goals, p.week);
    n.goalsDone = g.done.length;
    n.goalsTotal = g.total;
  }
  return n;
}

/** A spreadsheet file (CSV) that Excel and Google Sheets open; the BOM keeps names with accents readable. */
export function toCsv(rows: (string | number)[][]): string {
  const cell = (v: string | number) => {
    const s = String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");

/** Today's "finish your list" reminder, if it's still to come: checked in, not checked out, not a free day. */
export function checkOutReminderAt(time: string | null | undefined, now: Date, freeDay: string, checkedIn: boolean, checkedOut: boolean): Date | null {
  if (!time || !checkedIn || checkedOut || isFreeDay(dayKey(now), freeDay)) return null;
  const [h, m] = time.split(":").map(Number);
  const at = new Date(now); at.setHours(h, m, 0, 0);
  return at > now ? at : null;
}

/**
 * A phone number as WhatsApp links need it: digits only, with the country code.
 * Local Nigerian numbers ("0801 234 5678") get 234 in place of the leading 0; "+234…" and "00234…" keep theirs.
 */
export function waNumber(phone: string): string {
  let d = phone.replace(/[^0-9]/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = "234" + d.slice(1);
  else if (d.length === 10 && /^[789]/.test(d)) d = "234" + d;
  return d;
}

// ---------- Sponsors ----------

/** The parts of a team member record that sponsor lines need. */
export interface SponsorNode {
  uid: string;
  status: string;
  sponsorUid?: string | null;
  sponsorStatus?: "pending" | "accepted" | null;
  sponsorLine?: string[];
}

/** The line a member should have: their accepted sponsor, then that sponsor's own line. */
export function expectedLine(m: SponsorNode, all: SponsorNode[]): string[] {
  if (m.sponsorStatus !== "accepted" || !m.sponsorUid) return [];
  const s = all.find((x) => x.uid === m.sponsorUid && x.status === "active");
  return s ? [s.uid, ...(s.sponsorLine ?? [])] : [];
}

export const sameLine = (a: string[] | undefined, b: string[]) => (a ?? []).length === b.length && b.every((x, i) => (a ?? [])[i] === x);

/** Everyone below this member (their sponsored people, and theirs, ...), with how many levels down. */
export function downlineOf(uid: string, all: SponsorNode[]): { uid: string; level: number }[] {
  return all
    .filter((m) => m.status === "active" && (m.sponsorLine ?? []).includes(uid))
    .map((m) => ({ uid: m.uid, level: (m.sponsorLine ?? []).indexOf(uid) + 1 }))
    .sort((a, b) => a.level - b.level);
}

/**
 * Lines to rewrite after `root`'s line changed (given as `rootLine`): each accepted member below root, top down,
 * with the line they should now have. Parents come before their own sponsored people.
 */
export function lineUpdates(root: string, rootLine: string[], all: SponsorNode[]): { uid: string; line: string[] }[] {
  const lines = new Map<string, string[]>([[root, rootLine]]);
  const out: { uid: string; line: string[] }[] = [];
  const queue = [root];
  const seen = new Set(queue);
  while (queue.length) {
    const parent = queue.shift()!;
    for (const c of all) {
      if (c.sponsorUid !== parent || c.sponsorStatus !== "accepted" || c.status !== "active" || seen.has(c.uid)) continue;
      const line = [parent, ...lines.get(parent)!];
      if (line.includes(c.uid)) continue; // never loop
      seen.add(c.uid);
      lines.set(c.uid, line);
      if (!sameLine(c.sponsorLine, line)) out.push({ uid: c.uid, line });
      queue.push(c.uid);
    }
  }
  return out;
}

const TITLES = /^(mr|mrs|ms|miss|dr|prof|engr|pastor|chief|sir|madam|bro|sis|rev|alhaji|alhaja)\.?$/i;
/** How to call someone briefly: their first name, keeping a title ("Mr. Joseph Alalade" → "Mr. Joseph"). */
export function firstName(name: string): string {
  const w = name.trim().split(/\s+/);
  return w.length > 1 && TITLES.test(w[0]) ? `${w[0]} ${w[1]}` : w[0] ?? "";
}

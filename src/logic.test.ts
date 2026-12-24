import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS, Task, activeOn, carriedDays, dayView, isQuietHour, repeatLabel, streaks, upcomingReminders,
} from "./logic";

let n = 0;
const task = (p: Partial<Task>): Task => ({
  id: String(++n), title: "t" + n, starred: false, order: n, date: "2026-12-21",
  repeatDays: null, done: false, doneDate: null, doneDates: [], createdAt: n, ...p,
});

describe("day list", () => {
  it("carries unfinished one-off tasks forward", () => {
    const t = task({ date: "2026-12-19" });
    expect(dayView([t], "2026-12-21").normal).toHaveLength(1);
    expect(carriedDays(t, "2026-12-21")).toBe(2);
  });
  it("shows done one-off tasks only on the day they were done", () => {
    const t = task({ date: "2026-12-19", done: true, doneDate: "2026-12-20" });
    expect(dayView([t], "2026-12-20").done).toHaveLength(1);
    expect(dayView([t], "2026-12-21").total).toBe(0);
  });
  it("hides future one-off tasks", () => {
    expect(dayView([task({ date: "2026-12-22" })], "2026-12-21").total).toBe(0);
  });
  it("shows repeating tasks on their weekdays only", () => {
    const t = task({ date: "2026-12-01", repeatDays: [1, 3, 5] }); // Mon/Wed/Fri
    expect(dayView([t], "2026-12-21").total).toBe(1); // Monday
    expect(dayView([t], "2026-12-22").total).toBe(0); // Tuesday
  });
  it("tracks repeating completion per day", () => {
    const t = task({ date: "2026-12-01", repeatDays: [0, 1, 2, 3, 4, 5, 6], doneDates: ["2026-12-20"] });
    expect(dayView([t], "2026-12-20").doneCount).toBe(1);
    expect(dayView([t], "2026-12-21").doneCount).toBe(0);
  });
  it("puts starred tasks first", () => {
    const a = task({}), b = task({ starred: true });
    expect(activeOn([a, b], "2026-12-21").map((t) => t.id)).toEqual([b.id, a.id]);
  });
});

describe("reminders", () => {
  it("handles quiet hours across midnight", () => {
    expect(isQuietHour(23, DEFAULT_SETTINGS)).toBe(true);
    expect(isQuietHour(3, DEFAULT_SETTINGS)).toBe(true);
    expect(isQuietHour(8, DEFAULT_SETTINGS)).toBe(false);
    expect(isQuietHour(21, DEFAULT_SETTINGS)).toBe(false);
  });
  it("fires on the hour, skipping quiet hours and pauses", () => {
    const now = new Date(2026, 11, 21, 19, 30);
    const slots = upcomingReminders([task({})], { ...DEFAULT_SETTINGS, pausedUntil: new Date(2026, 11, 21, 20, 30).getTime() }, now, 3);
    expect(slots.map((s) => `${s.at.getDate()} ${s.at.getHours()}:${s.at.getMinutes()}`)).toEqual(["21 21:0", "22 8:0", "22 9:0"]);
  });
  it("stays silent when nothing is left", () => {
    expect(upcomingReminders([task({ done: true, doneDate: "2026-12-21" })], DEFAULT_SETTINGS, new Date(2026, 11, 21, 10), 5)).toEqual([]);
  });
});

describe("streaks", () => {
  const s = (date: string, total: number, done: number) => ({ date, total, done });
  it("counts today only when complete", () => {
    const stats = { "2026-12-19": s("2026-12-19", 3, 3), "2026-12-20": s("2026-12-20", 2, 2), "2026-12-21": s("2026-12-21", 2, 1) };
    expect(streaks(stats, "2026-12-21")).toEqual({ current: 2, best: 2 });
    stats["2026-12-21"].done = 2;
    expect(streaks(stats, "2026-12-21").current).toBe(3);
  });
  it("breaks on incomplete or missing days, skips empty days", () => {
    const stats = {
      "2026-12-15": s("2026-12-15", 1, 1), "2026-12-16": s("2026-12-16", 1, 1), "2026-12-17": s("2026-12-17", 1, 1),
      "2026-12-18": s("2026-12-18", 2, 1),
      "2026-12-19": s("2026-12-19", 1, 1), "2026-12-20": s("2026-12-20", 0, 0),
    };
    expect(streaks(stats, "2026-12-21")).toEqual({ current: 1, best: 3 });
  });
});

it("labels repeats", () => {
  expect(repeatLabel([1, 2, 3, 4, 5])).toBe("Weekdays");
  expect(repeatLabel([5, 1, 0])).toBe("Mon, Fri, Sun");
});

import { Goal, goalCarriedWeeks, isGoalDone, weekOf, weekSummary, weekView, weeklyNudge } from "./logic";

let gn = 0;
const goal = (p: Partial<Goal>): Goal => ({
  id: "g" + ++gn, title: "goal" + gn, target: 1, weekStart: "2026-12-21", repeat: false,
  count: 0, doneWeek: null, counts: {}, order: gn, createdAt: gn, ...p,
});

describe("weekly goals", () => {
  it("finds the Monday of a week", () => {
    expect(weekOf("2026-12-21")).toBe("2026-12-21"); // Monday
    expect(weekOf("2026-12-27")).toBe("2026-12-21"); // Sunday
    expect(weekOf("2026-12-28")).toBe("2026-12-28");
    expect(weekOf("2027-01-01")).toBe("2026-12-28"); // across the new year
  });
  it("counts progress toward a target", () => {
    const g = goal({ target: 3, count: 2 });
    expect(isGoalDone(g, "2026-12-21")).toBe(false);
    expect(weekView([g], "2026-12-21")).toMatchObject({ total: 1, doneCount: 0 });
    const done = goal({ target: 3, count: 3, doneWeek: "2026-12-21" });
    expect(weekView([done], "2026-12-21").doneCount).toBe(1);
  });
  it("carries unfinished one-off goals to the next week, and drops finished ones", () => {
    const open = goal({ weekStart: "2026-12-14" });
    const finished = goal({ weekStart: "2026-12-14", count: 1, doneWeek: "2026-12-14" });
    const v = weekView([open, finished], "2026-12-21");
    expect(v.active.map((g) => g.id)).toEqual([open.id]);
    expect(goalCarriedWeeks(open, "2026-12-21")).toBe(1);
  });
  it("keeps repeating goals' progress per week", () => {
    const g = goal({ repeat: true, target: 2, weekStart: "2026-12-14", counts: { "2026-12-14": 2 } });
    expect(isGoalDone(g, "2026-12-14")).toBe(true);
    expect(isGoalDone(g, "2026-12-21")).toBe(false);
    expect(weekSummary([g], "2026-12-14").done).toHaveLength(1);
  });
  it("nudges on Sunday at 6 PM only when goals are left", () => {
    const s = { ...DEFAULT_SETTINGS };
    const n = weeklyNudge([goal({})], s, new Date(2026, 11, 22, 10));
    expect(n && [n.at.getDay(), n.at.getHours(), n.at.getDate()]).toEqual([0, 18, 27]);
    expect(weeklyNudge([goal({ count: 1, doneWeek: "2026-12-21" })], s, new Date(2026, 11, 22, 10))).toBeNull();
    expect(weeklyNudge([goal({})], { ...s, weeklyNudge: false }, new Date(2026, 11, 22, 10))).toBeNull();
  });
});

import { autoCheck, checkInReminders, checkState, isLate, missedRun, lastCheckIn, MemberStatus } from "./logic";

describe("team check-in", () => {
  const at = (day: string, h: number, m = 0) => { const d = new Date(day + "T00:00:00"); d.setHours(h, m); return d.getTime(); };
  it("late means at or after the deadline", () => {
    expect(isLate(at("2026-03-09", 11, 59), "12:00")).toBe(false);
    expect(isLate(at("2026-03-09", 12, 0), "12:00")).toBe(true);
    expect(isLate(at("2026-03-09", 13, 15), "12:00")).toBe(true);
  });
  it("checks out when everything is done, and back in when a task is added", () => {
    expect(autoCheck({ date: "d", total: 3, done: 2, checkInAt: 1 }, 3, 3, 9)).toEqual({ checkOutAt: 9 });
    expect(autoCheck(undefined, 2, 2, 9)).toEqual({ checkInAt: 9, checkOutAt: 9 });
    expect(autoCheck({ date: "d", total: 3, done: 3, checkInAt: 1, checkOutAt: 5 }, 4, 3, 9)).toEqual({ checkOutAt: null });
    expect(autoCheck({ date: "d", total: 3, done: 3, checkInAt: 1, checkOutAt: 5 }, 3, 3, 9)).toBeNull();
    expect(autoCheck(undefined, 0, 0, 9)).toBeNull();
    expect(autoCheck({ date: "d", total: 2, done: 1, checkInAt: 1 }, 2, 1, 9)).toBeNull();
  });
  it("dashboard state", () => {
    const s = (p: Partial<MemberStatus>): MemberStatus => ({ day: "2026-03-09", officeId: "o", total: 3, done: 1, checkInAt: null, checkOutAt: null, lastCheckInDay: null, streak: 0, goalsTotal: 0, goalsDone: 0, updatedAt: 0, ...p });
    expect(checkState(undefined, "2026-03-09", "12:00", "sun")).toBe("none");
    expect(checkState(s({ checkInAt: at("2026-03-09", 8, 42) }), "2026-03-09", "12:00", "sun")).toBe("in");
    expect(checkState(s({ checkInAt: at("2026-03-09", 13) }), "2026-03-09", "12:00", "sun")).toBe("late");
    expect(checkState(s({ checkInAt: 1, checkOutAt: 2 }), "2026-03-09", "12:00", "sun")).toBe("out");
    expect(checkState(s({ day: "2026-03-08", checkInAt: 1 }), "2026-03-09", "12:00", "sun")).toBe("none"); // yesterday's
    expect(checkState(undefined, "2026-03-08", "12:00", "sun")).toBe("free"); // Sunday
  });
  it("counts missed working days in a row, skipping the free day", () => {
    // Mon 2026-03-09. Last check-in Wed 03-04; Thu, Fri, Sat count, Sun is free → 3 by Monday.
    expect(missedRun("2026-03-04", "2026-01-01", "2026-03-09", "sun")).toBe(4 - 1);
    expect(missedRun("2026-03-08", "2026-01-01", "2026-03-09", "sun")).toBe(0);
    expect(missedRun(null, "2026-03-06", "2026-03-09", "none")).toBe(3);
    expect(missedRun(null, "2026-03-09", "2026-03-09", "none")).toBe(0);
  });
  it("finds the last check-in", () => {
    expect(lastCheckIn({ "2026-03-02": { date: "", total: 1, done: 1, checkInAt: 5 }, "2026-03-05": { date: "", total: 1, done: 0 } })).toBe("2026-03-02");
    expect(lastCheckIn({})).toBeNull();
  });
  it("reminds an hour before the deadline on working days", () => {
    const now = new Date(2026, 2, 7, 9, 0); // Saturday 9 AM
    const r = checkInReminders(now, "12:00", "sun", false);
    expect(r.map((d) => [d.getDate(), d.getHours()])).toEqual([[7, 11], [9, 11], [10, 11]]);
    expect(checkInReminders(now, "12:00", "sun", true)[0].getDate()).toBe(9);
    expect(checkInReminders(new Date(2026, 2, 9, 11, 30), "12:00", "none", false)[0].getDate()).toBe(10);
  });
});

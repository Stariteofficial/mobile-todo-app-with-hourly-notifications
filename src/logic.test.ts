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

import { Goal, goalCarriedWeeks, isGoalDone, weekOf, weekSummary, weekView, weeklyNudge, weeklyNudges } from "./logic";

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
  it("also nudges on Friday at 5:30 PM, and each can be turned off", () => {
    const s = { ...DEFAULT_SETTINGS };
    const at = (n: { at: Date }) => [n.at.getDay(), n.at.getHours(), n.at.getMinutes(), n.at.getDate()];
    expect(weeklyNudges([goal({})], s, new Date(2026, 11, 22, 10)).map(at)).toEqual([[5, 17, 30, 25], [0, 18, 0, 27]]);
    expect(weeklyNudges([goal({})], s, new Date(2026, 11, 25, 18)).map(at)).toEqual([[0, 18, 0, 27], [5, 17, 30, 1]]);
    expect(weeklyNudges([goal({})], { ...s, fridayNudge: false }, new Date(2026, 11, 22, 10)).map(at)).toEqual([[0, 18, 0, 27]]);
    expect(weeklyNudges([goal({ count: 1, doneWeek: "2026-12-21" })], s, new Date(2026, 11, 22, 10))).toEqual([]);
  });
});

import { waNumber } from "./logic";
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

import { BigGoal, earnedBadges, onTimeThisWeek, teamStreak, trackOf, bigProgress, cycleWeek, DayStat } from "./logic";

describe("team streaks", () => {
  // Week of Mon 2026-03-02 .. Sun 03-08, then Mon 03-09.
  const out = (...days: string[]) => Object.fromEntries(days.map((d) => [d, { date: d, total: 2, done: 2, checkInAt: 1, checkOutAt: 2 } as DayStat]));
  it("counts check-outs; free day is neutral", () => {
    const st = out("2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06", "2026-03-07");
    const r = teamStreak(st, "2026-03-09", "sun", "2026-03-02"); // Sunday free, Monday (today) in progress
    expect(r.current).toBe(6);
    expect(r.freezes).toEqual([]);
  });
  it("one missed day a week is frozen; a second breaks it", () => {
    const st = out("2026-03-02", "2026-03-04", "2026-03-05");
    let r = teamStreak(st, "2026-03-06", "sun", "2026-03-02");
    expect(r.freezes).toEqual(["2026-03-03"]);
    expect(r.current).toBe(3);
    const st2 = out("2026-03-02", "2026-03-05");
    r = teamStreak(st2, "2026-03-06", "sun", "2026-03-02");
    expect(r.current).toBe(1);
    expect(r.missed).toEqual(["2026-03-04"]);
    expect(r.best).toBe(1);
  });
  it("a day with nothing to do is neutral; today counts once checked out", () => {
    const st = { ...out("2026-03-02", "2026-03-04"), "2026-03-03": { date: "", total: 0, done: 0 } };
    expect(teamStreak(st, "2026-03-04", "none", "2026-03-02").current).toBe(2);
  });
  it("on-time check-ins this week", () => {
    const at = (d: string, h: number) => new Date(`${d}T${String(h).padStart(2, "0")}:00:00`).getTime();
    const st: Record<string, DayStat> = {
      "2026-03-09": { date: "", total: 1, done: 1, checkInAt: at("2026-03-09", 9) },
      "2026-03-10": { date: "", total: 1, done: 1, checkInAt: at("2026-03-10", 13) },
    };
    // Wednesday 10 AM: Wed not counted yet (before deadline, not checked in).
    expect(onTimeThisWeek(st, "2026-03-11", "sun", "12:00", "2026-01-01", new Date("2026-03-11T10:00:00"))).toEqual({ onTime: 1, days: 2 });
    expect(onTimeThisWeek(st, "2026-03-11", "sun", "12:00", "2026-01-01", new Date("2026-03-11T15:00:00"))).toEqual({ onTime: 1, days: 3 });
  });
});

describe("badges", () => {
  const out = (...days: string[]) => Object.fromEntries(days.map((d) => [d, { date: d, total: 1, done: 1, checkInAt: 1, checkOutAt: 2 } as DayStat]));
  const badges = (stats: Record<string, DayStat>, today: string, freeDay = "sun") =>
    earnedBadges({ stats, tasks: [], goals: [], today, freeDay, joinedDay: "2026-03-02", streak: teamStreak(stats, today, freeDay, "2026-03-02") });
  it("first check-out, first week and 5-day streak", () => {
    expect(badges(out("2026-03-02"), "2026-03-03")).toEqual(["first"]);
    const week = out("2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06", "2026-03-07");
    expect(badges(week, "2026-03-09")).toEqual(["first", "week", "streak5"]);
  });
  it("comeback after a missed day", () => {
    expect(badges(out("2026-03-02", "2026-03-04"), "2026-03-05")).toContain("comeback");
    expect(badges(out("2026-03-02", "2026-03-03"), "2026-03-04")).not.toContain("comeback");
  });
});

describe("12-week goals", () => {
  const g = (p: Partial<BigGoal>): BigGoal => ({ id: "g", cycleId: "c", title: "", why: "", mode: "number", target: 20, current: 9, steps: [], order: 0, createdAt: 0, ...p });
  it("progress by number or steps", () => {
    expect(bigProgress(g({}))).toBeCloseTo(0.45);
    expect(bigProgress(g({ mode: "steps", steps: [{ id: "1", title: "", done: true }, { id: "2", title: "", done: false }] }))).toBe(0.5);
  });
  it("on track compared with time passed", () => {
    expect(trackOf(0.5, 0.5)).toBe("on");
    expect(trackOf(0.4, 0.5)).toBe("slight");
    expect(trackOf(0.3, 0.5)).toBe("behind");
    expect(trackOf(1, 0.2)).toBe("done");
  });
  it("week number", () => {
    expect(cycleWeek({ id: "c", start: "2026-03-02", createdAt: 0 }, "2026-03-02")).toBe(1);
    expect(cycleWeek({ id: "c", start: "2026-03-02", createdAt: 0 }, "2026-04-12")).toBe(6);
  });
});

import { birthdayIn, isBirthday, nextBirthday, upcomingBirthdays, rankBoard, outsThisWeek, calendarLink, BoardEntry } from "./logic";

describe("birthdays", () => {
  it("29 February shows on 28 February in other years", () => {
    expect(birthdayIn("02-29", 2027)).toBe("2027-02-28");
    expect(birthdayIn("02-29", 2028)).toBe("2028-02-29");
    expect(isBirthday("02-29", "2027-02-28")).toBe(true);
    expect(isBirthday("03-14", "2027-03-14")).toBe(true);
    expect(isBirthday(null, "2027-03-14")).toBe(false);
  });
  it("next birthday and the coming week", () => {
    expect(nextBirthday("01-05", "2026-12-24")).toBe("2027-01-05");
    const people = [{ n: "Ada", birthday: "12-26" }, { n: "Tunde", birthday: "12-24" }, { n: "Bisi", birthday: "01-02" }, { n: "Kemi", birthday: null }];
    expect(upcomingBirthdays(people, "2026-12-24").map((x) => [x.person.n, x.day])).toEqual([["Ada", "2026-12-26"]]);
    expect(upcomingBirthdays(people, "2026-12-24", 10).map((x) => x.person.n)).toEqual(["Ada", "Bisi"]);
  });
});

describe("leaderboard", () => {
  const e = (name: string, outs: number, days: number, onTime: number, goalsDone = 0, week = "2026-03-09"): BoardEntry => ({ uid: name, name, officeId: "o", week, outs, days, onTime, goalsDone });
  it("ranks by consistency, then on time, then goals", () => {
    const r = rankBoard([e("A", 3, 4, 4), e("B", 4, 4, 1), e("C", 4, 4, 3), e("D", 4, 4, 3, 2), e("Old", 5, 5, 5, 0, "2026-03-02"), e("New", 0, 0, 0)], "2026-03-09");
    expect(r.map((x) => x.name)).toEqual(["D", "C", "B", "A", "New"]);
  });
  it("check-outs this week", () => {
    const st = { "2026-03-09": { date: "", total: 1, done: 1, checkOutAt: 1 }, "2026-03-10": { date: "", total: 2, done: 1 } };
    expect(outsThisWeek(st, "2026-03-11", "sun", "2026-01-01")).toEqual({ outs: 1, days: 2 });
  });
});

describe("calendar link", () => {
  it("all-day and timed", () => {
    expect(calendarLink("Team meeting", "2026-03-14")).toContain("dates=20260314%2F20260315");
    expect(calendarLink("Team meeting", "2026-03-14", "14:30")).toContain("dates=20260314T143000%2F20260314T153000");
  });
});

import { weekNumbers, toCsv } from "./logic";

describe("weekly report", () => {
  it("counts a member's week", () => {
    const at = (d: string, h: number) => new Date(`${d}T${String(h).padStart(2, "0")}:00:00`).getTime();
    const stats = {
      "2026-03-09": { date: "", total: 4, done: 4, checkInAt: at("2026-03-09", 9), checkOutAt: at("2026-03-09", 17) },
      "2026-03-10": { date: "", total: 3, done: 2, checkInAt: at("2026-03-10", 13) },
      "2026-03-12": { date: "", total: 2, done: 2, checkInAt: at("2026-03-12", 8), checkOutAt: at("2026-03-12", 16) },
    };
    const n = weekNumbers({ stats, goals: [], week: "2026-03-09", today: "2026-03-16", freeDay: "sun", joinedDay: "2026-01-01", deadline: "12:00" });
    expect(n).toMatchObject({ workDays: 6, checkIns: 3, onTime: 2, late: 1, checkOuts: 2, missed: 4, tasksDone: 8, tasksTotal: 9 });
  });
  it("makes a spreadsheet file", () => {
    expect(toCsv([["Name", "Note"], ["Ada, B", 'say "hi"']])).toBe('\uFEFFName,Note\r\n"Ada, B","say ""hi"""\r\n');
  });
});

import { checkOutReminderAt } from "./logic";
describe("finish-your-list reminder", () => {
  const now = new Date("2026-03-10T10:00:00"); // a Tuesday
  it("only when checked in, not checked out, later today, on a working day", () => {
    expect(checkOutReminderAt("17:00", now, "sun", true, false)?.getHours()).toBe(17);
    expect(checkOutReminderAt("17:00", now, "sun", false, false)).toBeNull();
    expect(checkOutReminderAt("17:00", now, "sun", true, true)).toBeNull();
    expect(checkOutReminderAt("09:00", now, "sun", true, false)).toBeNull();
    expect(checkOutReminderAt(null, now, "sun", true, false)).toBeNull();
    expect(checkOutReminderAt("17:00", new Date("2026-03-15T10:00:00"), "sun", true, false)).toBeNull();
  });
});

describe("waNumber", () => {
  it("adds Nigeria's country code to local numbers", () => {
    expect(waNumber("0801 234 5678")).toBe("2348012345678");
    expect(waNumber("08012345678")).toBe("2348012345678");
    expect(waNumber("801 234 5678")).toBe("2348012345678");
  });
  it("keeps numbers that already have a country code", () => {
    expect(waNumber("+234 801 234 5678")).toBe("2348012345678");
    expect(waNumber("2348012345678")).toBe("2348012345678");
    expect(waNumber("00234 801 234 5678")).toBe("2348012345678");
    expect(waNumber("+44 7700 900123")).toBe("447700900123");
  });
});

import { downlineOf, expectedLine, lineUpdates } from "./logic";
describe("sponsor lines", () => {
  const n = (uid: string, sponsorUid: string | null, sponsorLine: string[], sponsorStatus: "accepted" | "pending" | null = sponsorUid ? "accepted" : null) =>
    ({ uid, status: "active", sponsorUid, sponsorLine, sponsorStatus });
  // Joy sponsors Ada; Ada sponsors Bisi and Kemi; Kemi sponsors Sam. Tunde asked Ada (pending).
  const all = [n("joy", null, []), n("ada", "joy", ["joy"]), n("bisi", "ada", ["ada", "joy"]), n("kemi", "ada", ["ada", "joy"]),
    n("sam", "kemi", ["kemi", "ada", "joy"]), n("tunde", "ada", [], "pending")];
  it("expected line follows the accepted sponsor", () => {
    expect(expectedLine(all[4], all)).toEqual(["kemi", "ada", "joy"]);
    expect(expectedLine(all[5], all)).toEqual([]);
  });
  it("downline lists everyone below, by level", () => {
    expect(downlineOf("joy", all)).toEqual([{ uid: "ada", level: 1 }, { uid: "bisi", level: 2 }, { uid: "kemi", level: 2 }, { uid: "sam", level: 3 }]);
    expect(downlineOf("kemi", all)).toEqual([{ uid: "sam", level: 1 }]);
  });
  it("line updates run top down after a change above", () => {
    // Joy gets a sponsor, Lola: Ada's line and everyone below change.
    const after = all.map((m) => (m.uid === "joy" ? n("joy", "lola", ["lola"]) : m));
    expect(lineUpdates("joy", ["lola"], after)).toEqual([
      { uid: "ada", line: ["joy", "lola"] },
      { uid: "bisi", line: ["ada", "joy", "lola"] },
      { uid: "kemi", line: ["ada", "joy", "lola"] },
      { uid: "sam", line: ["kemi", "ada", "joy", "lola"] },
    ]);
    expect(lineUpdates("joy", [], all)).toEqual([]);
  });
});

describe("firstName", () => {
  it("keeps a title with the first name", async () => {
    const { firstName } = await import("./logic");
    expect(firstName("Mr. Joseph Alalade")).toBe("Mr. Joseph");
    expect(firstName("Ada Bello")).toBe("Ada");
    expect(firstName("Pastor Tunde")).toBe("Pastor Tunde");
    expect(firstName("Mr")).toBe("Mr");
  });
});

import { teamCycleStart, nextStarts } from "./logic";
describe("team 12 weeks", () => {
  it("starts on the anchor, then every 12 weeks", () => {
    expect(teamCycleStart("2027-01-04", "2026-12-27")).toBe("2027-01-04");
    expect(teamCycleStart("2027-01-04", "2027-01-04")).toBe("2027-01-04");
    expect(teamCycleStart("2027-01-04", "2027-03-28")).toBe("2027-01-04");
    expect(teamCycleStart("2027-01-04", "2027-03-29")).toBe("2027-03-29");
    expect(teamCycleStart("2027-01-04", "2027-07-01")).toBe("2027-06-21");
    expect(nextStarts("2027-01-04", 4)).toEqual(["2027-03-29", "2027-06-21", "2027-09-13", "2027-12-06"]);
  });
});

// Hourly reminders on each platform.
//  - Android: notifications are scheduled ahead on the phone (they fire even if the app is closed).
//  - Desktop (Electron) and browser: a timer fires them while the app is running (the desktop app
//    keeps running in the system tray when you close its window).
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { LocalNotifications } from "@capacitor/local-notifications";
import { auth } from "./firebase";
import {
  Goal, Settings, Task, activeOn, addDays, checkOutReminderAt, isBirthday, nextBirthday, parseDay, checkInReminders, dayKey, deadlineLabel, isQuietHour, reminderText, upcomingReminders, weeklyNudges,
} from "./logic";

/** Team members: when to remind them to check in. */
/** Team members: when to remind them to check in (checkIns false: no check-in reminders, e.g. the overall leader). */
export type CheckInInfo = { deadline: string; freeDay: string; checkedInToday: boolean; checkedOutToday?: boolean; checkIns?: boolean; birthday?: string | null; name?: string } | null;

/** 8 AM on the member's next birthday (today's, if it's still before 8). */
function birthdayAt(birthday: string | null | undefined, now = new Date()): Date | null {
  if (!birthday) return null;
  const today = dayKey(now);
  const day = nextBirthday(birthday, today);
  const at = parseDay(day);
  at.setHours(8, 0, 0, 0);
  if (at <= now) {
    const next = parseDay(nextBirthday(birthday, addDays(today, 1)));
    next.setHours(8, 0, 0, 0);
    return next;
  }
  return at;
}
function checkOutText() {
  return { title: "Finish your list to check out", body: "A few tasks are left for today. Tick them off to check out. 🏁" };
}
function birthdayText(name?: string) {
  const first = name?.split(" ")[0];
  return { title: `🎂 Happy birthday${first ? `, ${first}` : ""}!`, body: "The whole team is celebrating you today. 🎉" };
}

function checkInText(deadline: string) {
  return { title: "Time to check in", body: `Add today's tasks and tap “Post today's list” before ${deadlineLabel(deadline)}.` };
}
import { markDoneById, saveSettings } from "./store";

declare global {
  interface Window {
    desktop?: {
      show: () => void;
      getStartAtLogin: () => Promise<boolean>;
      setStartAtLogin: (on: boolean) => Promise<void>;
    };
  }
}

export const isAndroid = Capacitor.getPlatform() === "android";
export const isDesktop = !!window.desktop;

const CHANNEL = "reminders";
const ACTION_TYPE = "REMINDER";
const SCHEDULE_AHEAD = 24; // reminders queued on the phone; refreshed every time the app opens

let androidReady: Promise<void> | null = null;

function initAndroid() {
  androidReady ??= (async () => {
    await LocalNotifications.createChannel({
      id: CHANNEL, name: "Hourly reminders", description: "Hourly nudges for unfinished tasks",
      importance: 4, visibility: 1, vibration: true,
    });
    await LocalNotifications.registerActionTypes({
      types: [{ id: ACTION_TYPE, actions: [
        { id: "done", title: "Done ✓" },
        { id: "snooze", title: "Snooze 1h" },
      ] }],
    });
    await LocalNotifications.addListener("localNotificationActionPerformed", async (e) => {
      await auth.authStateReady();
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      if (e.actionId === "done" && e.notification.extra?.taskId) {
        await markDoneById(uid, e.notification.extra.taskId, dayKey(new Date()));
      } else if (e.actionId === "snooze") {
        await saveSettings(uid, { pausedUntil: Date.now() + 3600_000 });
      }
    });
    // Opening the app clears old reminders from the notification shade.
    const clear = () => LocalNotifications.removeAllDeliveredNotifications().catch(() => {});
    clear();
    CapApp.addListener("resume", clear);
  })();
  return androidReady;
}

export async function permissionState(): Promise<"granted" | "denied" | "prompt"> {
  if (isAndroid) {
    const p = await LocalNotifications.checkPermissions();
    return p.display === "granted" ? "granted" : p.display === "denied" ? "denied" : "prompt";
  }
  if (!("Notification" in window)) return "denied";
  return Notification.permission === "default" ? "prompt" : Notification.permission;
}

export async function requestPermission(): Promise<boolean> {
  if (isAndroid) return (await LocalNotifications.requestPermissions()).display === "granted";
  if (!("Notification" in window)) return false;
  return (await Notification.requestPermission()) === "granted";
}

/** Android 12+: whether reminders can fire exactly on the hour. */
export async function exactAlarmState(): Promise<string> {
  if (!isAndroid) return "granted";
  return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm;
}

export async function requestExactAlarms() {
  await LocalNotifications.changeExactNotificationSetting();
  lastScheduleKey = ""; // reschedule with the new setting
}

let lastScheduleKey = "";

/** Android: replace the queued reminders with ones matching the current list. */
async function scheduleAndroid(tasks: Task[], settings: Settings, goals: Goal[], checkIn: CheckInInfo) {
  await initAndroid();
  const slots = upcomingReminders(tasks, settings, new Date(), SCHEDULE_AHEAD);
  const nudges = weeklyNudges(goals, settings, new Date());
  const checks = checkIn && checkIn.checkIns !== false && settings.remindersOn ? checkInReminders(new Date(), checkIn.deadline, checkIn.freeDay, checkIn.checkedInToday) : [];
  const bday = birthdayAt(checkIn?.birthday);
  const outAt = checkIn && checkIn.checkIns !== false
    ? checkOutReminderAt(settings.checkOutReminder, new Date(), checkIn.freeDay, checkIn.checkedInToday, !!checkIn.checkedOutToday) : null;
  const key = JSON.stringify([slots.map((s) => [s.at.getTime(), s.tasks.map((t) => t.id + t.title + t.starred)]), nudges.map((n) => [n.at.getTime(), n.left]), checks.map((d) => d.getTime()), bday?.getTime(), outAt?.getTime()]);
  if (key === lastScheduleKey) return;
  lastScheduleKey = key;

  const pending = await LocalNotifications.getPending();
  if (pending.notifications.length) {
    await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
  }
  if ((await permissionState()) !== "granted" || (!slots.length && !nudges.length && !checks.length && !bday && !outAt)) return;
  // Exact timing needs the "Alarms & reminders" permission; without it Android may deliver a few minutes late.
  const exact = (await exactAlarmState()) === "granted";
  await LocalNotifications.schedule({
    notifications: slots.map((s, i) => ({
      id: 1000 + i,
      ...reminderText(s),
      schedule: { at: s.at, allowWhileIdle: true },
      isExactNotification: exact,
      channelId: CHANNEL,
      actionTypeId: ACTION_TYPE,
      smallIcon: "ic_stat_todo",
      group: "hourly",
      extra: { taskId: s.tasks[0].id },
    })),
  });
  if (checks.length) {
    await LocalNotifications.schedule({
      notifications: checks.map((at, i) => ({
        id: 3000 + i, ...checkInText(checkIn!.deadline), schedule: { at, allowWhileIdle: true },
        isExactNotification: exact, channelId: CHANNEL, smallIcon: "ic_stat_todo",
      })),
    });
  }
  if (outAt) {
    await LocalNotifications.schedule({
      notifications: [{ id: 3100, ...checkOutText(), schedule: { at: outAt, allowWhileIdle: true }, isExactNotification: exact, channelId: CHANNEL, smallIcon: "ic_stat_todo" }],
    });
  }
  if (bday) {
    await LocalNotifications.schedule({
      notifications: [{ id: 4000, ...birthdayText(checkIn?.name), schedule: { at: bday, allowWhileIdle: true }, isExactNotification: exact, channelId: CHANNEL, smallIcon: "ic_stat_todo" }],
    });
  }
  if (nudges.length) {
    await LocalNotifications.schedule({
      notifications: nudges.map((n) => ({
        id: n.kind === "friday" ? 2001 : 2000, ...nudgeText(n.left, n.kind), schedule: { at: n.at, allowWhileIdle: true },
        isExactNotification: exact, channelId: CHANNEL, smallIcon: "ic_stat_todo",
      })),
    });
  }
}

function nudgeText(left: number, kind: "friday" | "sunday" = "sunday") {
  return {
    title: left === 1 ? "1 weekly goal left" : `${left} weekly goals left`,
    body: kind === "friday" ? "The weekend is close. A good push now and you'll finish the week strong! 💪" : "The week ends tonight. There's still time to finish strong! 💪",
  };
}

// Rebuilds run one at a time, and only for the newest list: if the list changes while a rebuild is
// running, the next one starts after it finishes. Otherwise an older rebuild could finish last and
// leave reminders with an out-of-date count.
type ReminderInput = { tasks: Task[]; settings: Settings; goals: Goal[]; checkIn: CheckInInfo };
let nextInput: ReminderInput | null = null;
let rebuilding = false;

async function queueAndroid(input: ReminderInput) {
  nextInput = input;
  if (rebuilding) return;
  rebuilding = true;
  try {
    while (nextInput) {
      const { tasks, settings, goals, checkIn } = nextInput;
      nextInput = null;
      try {
        await scheduleAndroid(tasks, settings, goals, checkIn);
      } catch (e) {
        lastScheduleKey = ""; // try again on the next change
        console.error("schedule failed", e);
      }
    }
  } finally {
    rebuilding = false;
  }
}

// Desktop / browser: check every 20s whether a new hour has started.
let latest: ReminderInput | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

function tick() {
  if (!latest) return;
  const { tasks, settings, goals, checkIn } = latest;
  const now = new Date();
  // The check-in reminder can fall on a half hour (deadline minus an hour).
  if (checkIn && checkIn.checkIns !== false && settings.remindersOn) {
    const due = checkInReminders(new Date(now.getTime() - 5 * 60_000), checkIn.deadline, checkIn.freeDay, checkIn.checkedInToday, 1)[0];
    if (due && due <= now && localStorage.getItem("lastCheckInReminder") !== String(due.getTime())) {
      localStorage.setItem("lastCheckInReminder", String(due.getTime()));
      showNow(checkInText(checkIn.deadline), "checkin");
    }
  }
  // "Finish your list" once a day at the member's chosen time.
  if (checkIn && checkIn.checkIns !== false && settings.checkOutReminder && checkIn.checkedInToday && !checkIn.checkedOutToday) {
    const at = checkOutReminderAt(settings.checkOutReminder, new Date(now.getTime() - 5 * 60_000), checkIn.freeDay, true, false);
    if (at && at <= now && localStorage.getItem("lastCheckOutReminder") !== dayKey(now)) {
      localStorage.setItem("lastCheckOutReminder", dayKey(now));
      showNow(checkOutText(), "checkout");
    }
  }
  // Birthday greeting, once, from 8 AM on the day.
  if (checkIn?.birthday && now.getHours() >= 8 && isBirthday(checkIn.birthday, dayKey(now)) && localStorage.getItem("lastBirthday") !== dayKey(now)) {
    localStorage.setItem("lastBirthday", dayKey(now));
    showNow(birthdayText(checkIn.name), "birthday");
  }
  // Weekly goals: Friday 5:30 PM and Sunday 6 PM, within 5 minutes of the time, once each.
  for (const n of weeklyNudges(goals, settings, new Date(now.getTime() - 5 * 60_000))) {
    if (n.at <= now && localStorage.getItem("lastNudge") !== String(n.at.getTime())) {
      localStorage.setItem("lastNudge", String(n.at.getTime()));
      showNow(nudgeText(n.left, n.kind), "weekly");
    }
  }
  const hour = new Date(now);
  hour.setMinutes(0, 0, 0);
  const firedKey = "lastReminder";
  if (now.getTime() - hour.getTime() > 5 * 60_000) return; // only within 5 min of the hour
  if (localStorage.getItem(firedKey) === String(hour.getTime())) return;
  localStorage.setItem(firedKey, String(hour.getTime()));
  if (!settings.remindersOn || isQuietHour(hour.getHours(), settings) || hour.getTime() < settings.pausedUntil) return;
  const active = activeOn(tasks, dayKey(hour));
  if (active.length) showNow(reminderText({ at: hour, tasks: active }));
}

function showNow({ title, body }: { title: string; body: string }, tag = "hourly") {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const n = new Notification(title, { body, tag });
  n.onclick = () => (window.desktop ? window.desktop.show() : window.focus());
}

/** Call whenever tasks or settings change. */
export function updateReminders(tasks: Task[], settings: Settings, goals: Goal[] = [], checkIn: CheckInInfo = null) {
  if (isAndroid) {
    queueAndroid({ tasks, settings, goals, checkIn });
    return;
  }
  latest = { tasks, settings, goals, checkIn };
  timer ??= setInterval(tick, 20_000);
}

export async function testNotification(tasks: Task[]) {
  const active = activeOn(tasks, dayKey(new Date()));
  const text = active.length
    ? reminderText({ at: new Date(), tasks: active })
    : { title: "LumiTrack", body: "Reminders are working 🎉" };
  if (isAndroid) {
    await initAndroid();
    await LocalNotifications.schedule({
      notifications: [{
        id: 999, ...text, schedule: { at: new Date(Date.now() + 3000) }, isExactNotification: false, channelId: CHANNEL,
        actionTypeId: active.length ? ACTION_TYPE : undefined, smallIcon: "ic_stat_todo",
        extra: active.length ? { taskId: active[0].id } : undefined,
      }],
    });
  } else {
    showNow(text);
  }
}

export function initPlatform() {
  if (isAndroid) initAndroid().catch((e) => console.error(e));
}

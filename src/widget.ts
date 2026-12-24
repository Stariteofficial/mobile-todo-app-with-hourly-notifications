// Android home-screen widgets: the app sends today's list, this week's goals and some quotes to
// them, and they open the app with lumitrack:// links (open, add, addgoal, done?id=, goal?id=).
import { registerPlugin } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { auth } from "./firebase";
import { Goal, Task, dayKey, goalProgress, weekOf } from "./logic";
import { markDoneById, stepGoalById } from "./store";
import { isAndroid } from "./reminders";
import { playTick } from "./sound";
import { ALL_DONE, QUOTES, SHORT, formatQuote, quoteOn } from "./quotes";

const WidgetBridge = registerPlugin<{ update(o: { data: string }): Promise<void> }>("WidgetBridge");

let last = "";

function shuffled<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
// One shuffle per app session, so the widget's hourly rotation isn't the same order every day.
const quoteOrder = shuffled(QUOTES);

export interface WidgetInput {
  date: string;
  total: number;
  done: number;
  streak: number;
  active: Task[];
  doneToday: Task[];
  week: string;
  goalsTotal: number;
  goalsDone: number;
  activeGoals: Goal[];
  doneGoals: Goal[];
}

export function updateWidget(p: WidgetInput | null) {
  if (!isAndroid) return;
  const quotes = quoteOn();
  const data = JSON.stringify(
    p
      ? {
          date: p.date, total: p.total, done: p.done, streak: p.streak,
          // Unfinished first, then today's finished ones (shown struck through).
          tasks: [
            ...p.active.slice(0, 50).map((t) => ({ id: t.id, title: t.title, starred: t.starred })),
            ...p.doneToday.slice(0, 30).map((t) => ({ id: t.id, title: t.title, starred: t.starred, done: true })),
          ],
          week: p.week, goalsTotal: p.goalsTotal, goalsDone: p.goalsDone,
          goals: [
            ...p.activeGoals.slice(0, 50).map((g) => ({ id: g.id, title: g.title, progress: goalProgress(g, p.week), target: g.target })),
            ...p.doneGoals.slice(0, 30).map((g) => ({ id: g.id, title: g.title, progress: goalProgress(g, p.week), target: g.target, done: true })),
          ],
          // The widgets pick one per hour.
          quotes: quotes ? quoteOrder.map(formatQuote) : [],
          shortQuotes: quotes ? quoteOrder.filter(SHORT).map((q) => `“${q.text}”`) : [],
          doneQuotes: quotes ? ALL_DONE.map(formatQuote) : [],
        }
      : { signedOut: true },
  );
  if (data === last) return;
  last = data;
  WidgetBridge.update({ data }).catch((e) => console.error("widget update failed", e));
}

/** Fired when a widget's + button is tapped, so the app can show the right tab and focus its input. */
export const ADD_EVENT = "lumitrack:add";
export const ADD_GOAL_EVENT = "lumitrack:addgoal";
/** Fired when a lumitrack://join?code=… link opens the app; the code is kept in PENDING_JOIN until used. */
export const JOIN_EVENT = "lumitrack:join";
export const PENDING_JOIN = "lumitrack.pendingJoin";

async function handle(url: string) {
  const u = new URL(url);
  const action = u.host || u.pathname.replace(/^\/+/, "");
  if (action === "join") {
    const code = u.searchParams.get("code");
    if (code) {
      localStorage.setItem(PENDING_JOIN, code);
      window.dispatchEvent(new Event(JOIN_EVENT));
    }
  } else if (action === "add") {
    window.dispatchEvent(new Event(ADD_EVENT));
  } else if (action === "addgoal") {
    window.dispatchEvent(new Event(ADD_GOAL_EVENT));
  } else if (action === "done" || action === "undone" || action === "goal" || action === "goalundo") {
    const id = u.searchParams.get("id");
    await auth.authStateReady();
    const uid = auth.currentUser?.uid;
    if (!id || !uid) return;
    if (action === "done" || action === "goal") playTick();
    const today = dayKey(new Date());
    if (action === "done" || action === "undone") await markDoneById(uid, id, today, action === "done");
    else await stepGoalById(uid, id, weekOf(today), action === "goal" ? 1 : -1);
    // Go back to the home screen once it's saved, so ticking from the widget feels quick.
    setTimeout(() => CapApp.minimizeApp().catch(() => {}), 700);
  }
}

export function initWidgetLinks() {
  if (!isAndroid) return;
  CapApp.addListener("appUrlOpen", ({ url }) => handle(url).catch(console.error));
  CapApp.getLaunchUrl().then((r) => { if (r?.url) handle(r.url).catch(console.error); });
}

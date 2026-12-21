// Android home-screen widgets: the app sends today's list to them, and they open the app with
// lumitrack:// links (open, add, done?id=...).
import { registerPlugin } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { auth } from "./firebase";
import { Task, dayKey } from "./logic";
import { markDoneById } from "./store";
import { isAndroid } from "./reminders";
import { playTick } from "./sound";

const WidgetBridge = registerPlugin<{ update(o: { data: string }): Promise<void> }>("WidgetBridge");

let last = "";

export function updateWidget(p: { date: string; total: number; done: number; streak: number; active: Task[] } | null) {
  if (!isAndroid) return;
  const data = JSON.stringify(
    p
      ? { date: p.date, total: p.total, done: p.done, streak: p.streak,
          tasks: p.active.slice(0, 50).map((t) => ({ id: t.id, title: t.title, starred: t.starred })) }
      : { signedOut: true },
  );
  if (data === last) return;
  last = data;
  WidgetBridge.update({ data }).catch((e) => console.error("widget update failed", e));
}

/** Fired when the widget's + button is tapped, so the Today screen can focus its input. */
export const ADD_EVENT = "lumitrack:add";

async function handle(url: string) {
  const u = new URL(url);
  const action = u.host || u.pathname.replace(/^\/+/, "");
  if (action === "add") {
    window.dispatchEvent(new Event(ADD_EVENT));
  } else if (action === "done") {
    const id = u.searchParams.get("id");
    await auth.authStateReady();
    const uid = auth.currentUser?.uid;
    if (!id || !uid) return;
    playTick();
    await markDoneById(uid, id, dayKey(new Date()));
    // Go back to the home screen once it's saved, so ticking from the widget feels quick.
    setTimeout(() => CapApp.minimizeApp().catch(() => {}), 700);
  }
}

export function initWidgetLinks() {
  if (!isAndroid) return;
  CapApp.addListener("appUrlOpen", ({ url }) => handle(url).catch(console.error));
  CapApp.getLaunchUrl().then((r) => { if (r?.url) handle(r.url).catch(console.error); });
}

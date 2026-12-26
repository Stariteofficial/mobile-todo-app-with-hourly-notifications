// "A new version is ready": the website publishes version.json once every download of a new
// version is in place; the app checks it when it opens and once a day while it stays open.
import { useEffect, useState } from "react";

const SITE = "https://daily-todo-5ec5d.web.app";
const DOWNLOADS = "https://github.com/Stariteofficial/lumitrack-downloads/releases/latest/download";
const DAY = 24 * 60 * 60 * 1000;

export const CURRENT = __APP_VERSION__;
const parts = (v: string) => v.split(".").map((n) => parseInt(n, 10) || 0);
export function isNewer(latest: string, current: string): boolean {
  if (!/^\d+\.\d+\.\d+$/.test(latest) || !/^\d+\.\d+\.\d+$/.test(current)) return false;
  const a = parts(latest), b = parts(current);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** Where this device gets the new version: the Android app, Windows or Mac installer; null = reload (browser). */
export function updateLink(): string | null {
  const w = window as { Capacitor?: { getPlatform(): string }; desktop?: unknown };
  if (w.Capacitor?.getPlatform() === "android") return `${DOWNLOADS}/LumiTrack.apk`;
  if (w.desktop) return /Mac/i.test(navigator.userAgent) ? `${DOWNLOADS}/LumiTrack-mac.dmg` : `${DOWNLOADS}/LumiTrack-Setup.exe`;
  return null;
}

/** The newest released version, if it's newer than this app; null when up to date or unknown. */
export function useUpdate(): string | null {
  const [latest, setLatest] = useState<string | null>(null);
  useEffect(() => {
    if (!/^\d+\.\d+\.\d+$/.test(CURRENT)) return; // a local test build
    let stop = false;
    const check = async () => {
      try {
        const r = await fetch(`${SITE}/version.json?t=${Date.now()}`, { cache: "no-store" });
        const v = ((await r.json()) as { version?: string }).version ?? "";
        if (!stop && isNewer(v, CURRENT)) setLatest(v);
      } catch { /* offline: try again later */ }
    };
    check();
    const timer = setInterval(check, DAY);
    return () => { stop = true; clearInterval(timer); };
  }, []);
  return latest;
}

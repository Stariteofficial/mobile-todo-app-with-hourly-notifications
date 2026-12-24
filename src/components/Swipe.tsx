// Swipe left to delete, shared by task and weekly goal rows: a short swipe shows a Delete button, a long one
// deletes straight away, and an Undo bar can put the item back for a few seconds.
import { PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";

const DELETED_EVENT = "lumitrack:deleted";
export const REVEAL = 88; // width of the Delete button

type Deleted = { title: string; restore: () => void };

/** Shows "Deleted … · Undo" wherever an UndoBar is on screen. */
export function announceDeleted(title: string, restore: () => void) {
  window.dispatchEvent(new CustomEvent<Deleted>(DELETED_EVENT, { detail: { title, restore } }));
}

export /**
 * Horizontal swipe on a row: a short swipe left shows the Delete button, a long one deletes.
 * Vertical movement is left to scrolling (touch-action: pan-y), and the drag handle keeps reordering.
 */
function useSwipe(enabled: boolean, onDelete: () => void) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; base: number; width: number; axis: "x" | "y" | null } | null>(null);
  const moved = useRef(false);
  const open = offset <= -REVEAL;

  // Close an open row when another is touched.
  useEffect(() => {
    if (!open) return;
    const close = () => setOffset(0);
    window.addEventListener("lumitrack:swipe-start", close);
    return () => window.removeEventListener("lumitrack:swipe-start", close);
  }, [open]);

  const handlers = enabled ? {
    onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
      if ((e.target as HTMLElement).closest(".handle, button, input")) return;
      if (!open) window.dispatchEvent(new Event("lumitrack:swipe-start"));
      start.current = { x: e.clientX, y: e.clientY, base: offset, width: e.currentTarget.offsetWidth, axis: null };
      moved.current = false;
    },
    onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
      const s = start.current;
      if (!s) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (!s.axis) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        s.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        if (s.axis === "x") { e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); }
      }
      if (s.axis !== "x") return;
      moved.current = true;
      setOffset(Math.min(0, Math.max(-s.width, s.base + dx)));
    },
    onPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
      const s = start.current;
      start.current = null;
      setDragging(false);
      if (!s || s.axis !== "x") return;
      const end = Math.min(0, s.base + (e.clientX - s.x));
      if (end < -s.width * 0.55) { setOffset(-s.width); onDelete(); }
      else setOffset(end < -REVEAL / 2 ? -REVEAL : 0);
    },
    onPointerCancel() { start.current = null; setDragging(false); setOffset((o) => (o < -REVEAL / 2 ? -REVEAL : 0)); },
  } : {};

  return {
    offset, dragging, open, handlers,
    /** True if this click ends a swipe (or closes an open row), so it shouldn't open the editor. */
    consumeClick() {
      if (moved.current) { moved.current = false; return true; }
      if (offset !== 0) { setOffset(0); return true; }
      return false;
    },
  };
}

/** "Deleted … · Undo" for a few seconds after a swipe. */
export function UndoBar() {
  const [item, setItem] = useState<Deleted | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const on = (e: Event) => {
      setItem((e as CustomEvent<Deleted>).detail);
      clearTimeout(timer);
      timer = setTimeout(() => setItem(null), 5000);
    };
    window.addEventListener(DELETED_EVENT, on);
    return () => { window.removeEventListener(DELETED_EVENT, on); clearTimeout(timer); };
  }, []);
  if (!item) return null;
  return (
    <div className="undo-bar" role="status">
      <span>Deleted “{item.title.length > 28 ? `${item.title.slice(0, 28)}…` : item.title}”</span>
      <button onClick={() => { item.restore(); setItem(null); }}>Undo</button>
    </div>
  );
}

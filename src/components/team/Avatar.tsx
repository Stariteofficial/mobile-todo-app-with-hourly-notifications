import { CSSProperties, useRef, useState } from "react";
import { TeamState, photoFromFile, removePhoto, savePhoto, usePhoto } from "../../team";

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/** A member's photo, or their initials if they haven't added one. */
export function Avatar({ uid, name, className = "", size, style }: { uid?: string | null; name: string; className?: string; size?: number; style?: CSSProperties }) {
  const photo = usePhoto(uid);
  const s: CSSProperties = size ? { width: size, height: size, fontSize: Math.round(size * 0.36), ...style } : style ?? {};
  return photo
    ? <img className={`avatar photo ${className}`} src={photo} alt="" style={s} draggable={false} />
    : <span className={`avatar ${className}`} style={s} aria-hidden="true">{initials(name)}</span>;
}

/** A row of overlapping faces, e.g. who celebrated you. */
export function Faces({ people, max = 5 }: { people: { uid: string; name: string }[]; max?: number }) {
  const shown = people.slice(0, max);
  return (
    <span className="faces">
      {shown.map((p) => <Avatar key={p.uid} uid={p.uid} name={p.name} />)}
      {people.length > max && <span className="avatar more">+{people.length - max}</span>}
    </span>
  );
}

/** Settings → My profile: add, change or remove your photo. */
export function PhotoPicker({ t }: { t: TeamState }) {
  const me = t.me!;
  const photo = usePhoto(me.uid);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function pick(f: File | undefined) {
    if (!f) return;
    setBusy(true); setError("");
    try { await savePhoto(t.teamId!, me.uid, await photoFromFile(f)); }
    catch (e) { setError(e instanceof Error && e.message ? e.message : "Couldn't save your photo. Check your connection and try again."); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  return (
    <div className="photo-picker">
      <button className="photo-face" onClick={() => input.current?.click()} disabled={busy} aria-label={photo ? "Change photo" : "Add photo"}>
        <Avatar uid={me.uid} name={me.name} className="xl" />
        <span className="photo-cam" aria-hidden="true">📷</span>
      </button>
      <div className="photo-text">
        <div className="actions">
          <button onClick={() => input.current?.click()} disabled={busy}>{busy ? "Saving…" : photo ? "Change photo" : "Add photo"}</button>
          {photo && <button className="danger-text" disabled={busy} onClick={async () => { setBusy(true); await removePhoto(t.teamId!, me.uid).catch(() => {}); setBusy(false); }}>Remove</button>}
        </div>
        <div className="muted small">Everyone in {t.team?.name ?? "your team"} can see your photo.</div>
        {error && <div className="error small">{error}</div>}
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}

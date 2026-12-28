import { Avatar } from "./Avatar";
import { useState } from "react";
import { parseDay, upcomingBirthdays } from "../../logic";
import {
  Announcement, Member, TeamEvent, TeamState, audienceOf, deleteAnnouncement, deleteEvent, fromLabelFor, officesLedBy, postAnnouncement, postEvent,
  useSeenBy,
} from "../../team";
import { addToCalendar, eventWhen } from "./TeamCards";

/** Team tab → News: announcements (with who has seen them) and the Upcoming list. */
export function News({ t, today, announcements, events, readOnly }: { t: TeamState; today: string; announcements: Announcement[]; events: TeamEvent[]; readOnly?: boolean }) {
  const me = t.me!;
  const owner = me.role === "owner";
  const mine = officesLedBy(me, t.offices);
  const officeName = (id: string | null) => (id ? t.offices.find((o) => o.id === id)?.name ?? "" : "Everyone");
  const upcoming = events.filter((e) => e.day >= today).sort((a, b) => (a.day + (a.time ?? "")).localeCompare(b.day + (b.time ?? "")));
  // Leaders see birthdays coming up in the offices they lead.
  const people = t.members.filter((m) => m.status === "active" && m.uid !== me.uid && (owner || m.officeId === me.officeId));
  const birthdays = readOnly ? [] : upcomingBirthdays(people, today, 7);
  const canDelete = (p: { by: string }) => !readOnly && (p.by === me.uid || owner);

  const announce = (
    <>
      <div className="section-title">Announcements</div>
      {announcements.length === 0 && <p className="muted small">Nothing posted yet.{readOnly ? "" : " Tap + to post one. It shows at the top of Today until each member taps “Got it”."}</p>}
      {announcements.map((a) => readOnly
        ? <ReadOnlyAnnouncement key={a.id} a={a} officeName={officeName(a.officeId)} />
        : <AnnouncementRow key={a.id} t={t} a={a} officeName={officeName(a.officeId)} canDelete={canDelete(a)} />)}
    </>
  );
  return (
    <div className="news">
      <div className="section-title">Coming up</div>
      {upcoming.length === 0 && birthdays.length === 0 && <p className="muted small">No deadlines, meetings or events coming up.</p>}
      <div className="card-group">
        {upcoming.map((e) => (
          <div key={e.id} className="row up-row">
            <div>
              <div className="strong">{e.title}</div>
              <div className="small muted">{eventWhen(e, today)} · {officeName(e.officeId)}{e.body ? ` · ${e.body}` : ""}</div>
            </div>
            <div className="row-actions">
              <button className="small-btn" onClick={() => addToCalendar(e)}>+ Calendar</button>
              {canDelete(e) && <button className="icon-btn" aria-label="Remove" onClick={() => { if (confirm(`Remove "${e.title}"?`)) deleteEvent(t.teamId!, e.id); }}>✕</button>}
            </div>
          </div>
        ))}
        {birthdays.map(({ person, day }) => (
          <div key={person.uid} className="row up-row">
            <Avatar uid={person.uid} name={person.name} />
            <div className="member-name"><div className="strong">🎂 {person.name}</div>
              <div className="small muted">{parseDay(day).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}{owner && person.officeId ? ` · ${officeName(person.officeId)}` : ""}</div></div>
          </div>
        ))}
      </div>
      {birthdays.length > 0 && <p className="muted small">Birthdays in the next 7 days are shown to leaders only, so you can plan something.</p>}
      {announce}
      {!readOnly && mine.length === 0 && <p className="muted small">You don't lead an office.</p>}
    </div>
  );
}

function ReadOnlyAnnouncement({ a, officeName }: { a: Announcement; officeName: string }) {
  return (
    <div className="team-card announcement">
      <div className="tc-head">
        <span className="small strong tc-from"><Avatar uid={a.by} name={a.fromLabel} className="tiny" /> {a.fromLabel} → {officeName}</span>
        <span className="small muted">{new Date(a.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
      </div>
      <div className="tc-title">{a.title}</div>
      {a.body && <div className="tc-body">{a.body}</div>}
    </div>
  );
}

function AnnouncementRow({ t, a, officeName, canDelete }: { t: TeamState; a: Announcement; officeName: string; canDelete: boolean }) {
  const seen = useSeenBy(t.teamId!, a.id);
  const audience = audienceOf(a, t.members);
  const seenCount = audience.filter((m) => seen.includes(m.uid)).length;
  const [open, setOpen] = useState(false);
  const notYet: Member[] = audience.filter((m) => !seen.includes(m.uid));
  return (
    <div className="team-card announcement">
      <div className="tc-head">
        <span className="small strong tc-from"><Avatar uid={a.by} name={a.fromLabel} className="tiny" /> {a.fromLabel} → {officeName}</span>
        <span className="small muted">{new Date(a.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
      </div>
      <div className="tc-title">{a.title}</div>
      {a.body && <div className="tc-body">{a.body}</div>}
      <div className="tc-foot">
        <button className="link" onClick={() => setOpen(!open)}>👁 Seen by {seenCount} of {audience.length}</button>
        {canDelete && <button className="link danger-link" onClick={() => { if (confirm(`Remove "${a.title}"?`)) deleteAnnouncement(t.teamId!, a.id); }}>Remove</button>}
      </div>
      {open && notYet.length > 0 && <div className="small muted">Not seen yet: {notYet.map((m) => m.name).join(", ")}</div>}
    </div>
  );
}

export function PostForm({ t, kind, today, onDone }: { t: TeamState; kind: "announcement" | "event"; today: string; onDone: () => void }) {
  const me = t.me!;
  const owner = me.role === "owner";
  const mine = officesLedBy(me, t.offices);
  const [to, setTo] = useState<string | null>(owner ? null : mine[0]?.id ?? null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [day, setDay] = useState(today);
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const send = async () => {
    if (!title.trim()) return setErr(kind === "event" ? "Type what's happening." : "Type a title.");
    setBusy(true); setErr("");
    const base = { title: title.trim(), body: body.trim(), officeId: to, by: me.uid, fromLabel: fromLabelFor(me, t.team!, t.offices) };
    try {
      if (kind === "announcement") await postAnnouncement(t.teamId!, base);
      else await postEvent(t.teamId!, { ...base, day, time: time || null });
      onDone();
    } catch (e) {
      setErr(`Couldn't post: ${e instanceof Error ? e.message : e}`);
      setBusy(false);
    }
  };
  const chip = (on: boolean) => `chip ${on ? "on" : ""}`;
  return (
    <div className="assign">
      <button className="link back" onClick={onDone}>‹ Team</button>
      <h2 className="assign-title">{kind === "announcement" ? "Post an announcement" : "Add an event"}</h2>
      <div className="card-group pad form">
        <label><span>{kind === "announcement" ? "Title" : "What"}</span>
          <input autoFocus value={title} maxLength={120} placeholder={kind === "announcement" ? "e.g. Office closed on Friday" : "e.g. Monthly team meeting"} onChange={(e) => setTitle(e.target.value)} /></label>
        <label><span>{kind === "announcement" ? "Message" : "Details (optional)"}</span>
          <textarea value={body} rows={kind === "announcement" ? 4 : 2} maxLength={kind === "announcement" ? 1000 : 300} onChange={(e) => setBody(e.target.value)} /></label>
        {kind === "event" && (
          <div className="inline left">
            <label><span>Date</span><input type="date" value={day} min={today} onChange={(e) => setDay(e.target.value || today)} /></label>
            <label><span>Time (optional)</span><input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
          </div>
        )}
        <div>
          <span className="label">For</span>
          <div className="chips">
            {owner && <button className={chip(to === null)} onClick={() => setTo(null)}>Everyone</button>}
            {mine.map((o) => <button key={o.id} className={chip(to === o.id)} onClick={() => setTo(o.id)}>{owner ? o.name : `All of ${o.name}`}</button>)}
          </div>
          {!owner && <div className="muted small">You can post to {mine[0]?.name} only. {t.team?.ownerName} can post to everyone.</div>}
        </div>
        {kind === "announcement" && <div className="muted small">It shows at the top of Today until each person taps “Got it”. You'll see who has seen it.</div>}
        {err && <div className="error">{err}</div>}
        <div className="actions">
          <button onClick={onDone}>Cancel</button>
          <button className="primary" disabled={busy} onClick={send}>{kind === "announcement" ? "Post" : "Add"}</button>
        </div>
      </div>
    </div>
  );
}

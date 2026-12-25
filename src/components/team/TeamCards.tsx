import { useState } from "react";
import { addDays, calendarLink, firstName, isBirthday, parseDay } from "../../logic";
import {
  Announcement, Member, TeamEvent, TeamState, cheer, markSeen, openExternal, useCheersForMe, useContact, useMyCheers, useSeenByMe,
  whatsappLink,
} from "../../team";
import { SponsorRequests } from "./Sponsor";
import { Avatar, Faces } from "./Avatar";

export const eventWhen = (e: Pick<TeamEvent, "day" | "time">, today: string) => {
  const d = parseDay(e.day);
  const day = e.day === today ? "Today" : e.day === addDays(today, 1) ? "Tomorrow"
    : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  if (!e.time) return day;
  const [h, m] = e.time.split(":").map(Number);
  const t = new Date(d); t.setHours(h, m);
  return `${day}, ${t.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
};
export const addToCalendar = (e: TeamEvent) => openExternal(calendarLink(e.title, e.day, e.time, e.body));

/** The top of Today for team members: birthdays, new announcements and what's coming up. */
export function TeamCards({ uid, t, today, announcements, events }: { uid: string; t: TeamState; today: string; announcements: Announcement[]; events: TeamEvent[] }) {
  const me = t.me;
  const active = me?.status === "active";
  const birthdays = active ? t.members.filter((m) => m.status === "active" && isBirthday(m.birthday, today)) : [];
  const mineToday = birthdays.some((m) => m.uid === uid);
  const cheers = useCheersForMe(t.teamId, uid, today, mineToday);
  const cheered = useMyCheers(t.teamId, uid, today, birthdays.some((m) => m.uid !== uid));
  if (!active || !t.teamId) return null;
  const recent = announcements.filter((a) => a.by !== uid && a.createdAt > Date.now() - 30 * 86400_000);
  const soon = events.filter((e) => e.day >= today && e.day <= addDays(today, 14)).sort((a, b) => (a.day + (a.time ?? "")).localeCompare(b.day + (b.time ?? "")));

  return (
    <>
      <SponsorRequests t={t} />
      {birthdays.map((m) => m.uid === uid
        ? <MyBirthday key={m.uid} uid={uid} name={me!.name} teamName={t.team?.name ?? "team"} cheers={cheers} t={t} />
        : <BirthdayCard key={m.uid} t={t} m={m} today={today} cheered={cheered.includes(m.uid)} />)}
      {recent.map((a) => <AnnouncementCard key={a.id} teamId={t.teamId!} uid={uid} a={a} />)}
      {soon.length > 0 && <ComingUp events={soon} today={today} />}
    </>
  );
}

function MyBirthday({ uid, name, teamName, cheers, t }: { uid: string; name: string; teamName: string; cheers: { from: string; fromName: string }[]; t: TeamState }) {
  // Use their current name if they're still in the team.
  const people = cheers.map((c) => ({ uid: c.from, name: t.members.find((m) => m.uid === c.from)?.name ?? c.fromName }));
  const firsts = people.map((p) => firstName(p.name));
  const who = firsts.length === 1 ? firsts[0] : firsts.length === 2 ? `${firsts[0]} and ${firsts[1]}`
    : `${firsts[0]}, ${firsts[1]} and ${firsts.length - 2} ${firsts.length === 3 ? "other" : "others"}`;
  return (
    <div className="team-card birthday mine">
      <div className="confetti" aria-hidden="true">{["🎉", "🎊", "✨", "🎈", "🎉", "🎊", "✨", "🎈"].map((c, i) => <span key={i} style={{ left: `${6 + i * 12}%`, animationDelay: `${i * 0.25}s` }}>{c}</span>)}</div>
      <div className="bday-head"><Avatar uid={uid} name={name} className="xl" /></div>
      <div className="tc-title">🎂 Happy birthday, {firstName(name)}! 🎉</div>
      <div className="small">The whole {teamName} is celebrating you today.</div>
      {people.length > 0 && (
        <div className="cheered-by">
          <Faces people={people} />
          <div className="small strong">{who} celebrated you 🎉</div>
        </div>
      )}
    </div>
  );
}

function BirthdayCard({ t, m, today, cheered }: { t: TeamState; m: Member; today: string; cheered: boolean }) {
  const me = t.me!;
  // On their birthday the whole team may read the celebrant's number, so the wish opens their chat.
  // No number saved (or not readable) → WhatsApp opens and you pick the chat.
  const phone = useContact(t.teamId!, m.uid);
  const [busy, setBusy] = useState(false);
  const text = `Happy birthday ${firstName(m.name)}! 🎉 Wishing you a wonderful year ahead.`;
  return (
    <div className="team-card birthday">
      <div className="tc-person">
        <Avatar uid={m.uid} name={m.name} className="big" />
        <div>
          <div className="tc-title">🎂 It's {firstName(m.name)}'s birthday today!</div>
          <div className="small muted">{m.name}{t.offices.find((o) => o.id === m.officeId) ? ` · ${t.offices.find((o) => o.id === m.officeId)!.name}` : ""}</div>
        </div>
      </div>
      <div className="actions">
        <button onClick={() => openExternal(whatsappLink(text, phone || undefined))}>💬 Wish on WhatsApp</button>
        <button className={cheered ? "done-btn" : "primary"} disabled={cheered || busy}
          onClick={async () => { setBusy(true); await cheer(t.teamId!, me, m.uid, today).catch(() => {}); setBusy(false); }}>
          {cheered ? "🎉 Celebrated" : "🎉 Celebrate"}
        </button>
      </div>
    </div>
  );
}

function AnnouncementCard({ teamId, uid, a }: { teamId: string; uid: string; a: Announcement }) {
  const seen = useSeenByMe(teamId, a.id, uid);
  if (seen !== false) return null;
  return (
    <div className="team-card announcement">
      <div className="tc-head"><span className="small strong tc-from"><Avatar uid={a.by} name={a.fromLabel} className="tiny" /> {a.fromLabel}</span><span className="small muted">{new Date(a.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span></div>
      <div className="tc-title">{a.title}</div>
      {a.body && <div className="tc-body">{a.body}</div>}
      <div className="actions"><button className="primary" onClick={() => markSeen(teamId, a.id, uid)}>Got it ✓</button></div>
    </div>
  );
}

function ComingUp({ events, today }: { events: TeamEvent[]; today: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? events : events.slice(0, 3);
  return (
    <div className="team-card upcoming">
      <div className="tc-head"><span className="small strong">📅 Coming up</span></div>
      {shown.map((e) => (
        <div key={e.id} className="up-row">
          <div><div className="strong">{e.title}</div><div className="small muted">{eventWhen(e, today)}{e.body ? ` · ${e.body}` : ""}</div></div>
          <button className="small-btn" onClick={() => addToCalendar(e)} title="Add to my calendar">+ Calendar</button>
        </div>
      ))}
      {events.length > 3 && <button className="link" onClick={() => setAll(!all)}>{all ? "Show less" : `Show all ${events.length}`}</button>}
    </div>
  );
}

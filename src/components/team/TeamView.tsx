import { Avatar } from "./Avatar";
import { useState } from "react";
import {
  FREE_DAYS, Member, Office, TeamState, addOffice, approve, badgeFor, birthdayLabel, copyText, createLeaderInvite,
  leaderInviteText, memberInviteText, officesLedBy, openExternal, removeMember, resetMemberCode, setRole, updateOffice,
  updateTeam, isLeader, useAssignments, useContact, useStatuses, whatsappLink, LEADER_INVITE_DAYS, handOver,
} from "../../team";
import { DEFAULT_TEAM_START, deadlineLabel, minutesOf, nextStarts, weekOf } from "../../logic";
import { Dashboard, WhatsAppChip, rowButton } from "./Dashboard";
import { MemberDay } from "./MemberDay";
import { AssignForm, AssignedList } from "./Assign";
import { News } from "./News";
import { Report } from "./Report";
import { parseDay } from "../../logic";
import { Leaderboard } from "./Leaderboard";
import { SponsorAdmin, SponsorView, useMyPeople } from "./Sponsor";
import { Announcement, TeamEvent } from "../../team";

/** The Team tab: shown to the overall team leader and the office team leaders. */
export function TeamView({ uid, t, today, announcements, events }: { uid: string; t: TeamState; today: string; announcements: Announcement[]; events: TeamEvent[] }) {
  const me = t.me!;
  const team = t.team;
  const owner = me.role === "owner";
  const mine = officesLedBy(me, t.offices);
  const [officeId, setOfficeId] = useState<string>("");
  const office = mine.find((o) => o.id === officeId) ?? mine[0];
  const [open, setOpen] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [section, setSection] = useState<"today" | "assigned" | "news" | "members" | "people">("today");
  const myPeople = useMyPeople(t);
  const orgTab = myPeople.length > 0 || t.me?.role === "owner";
  const [person, setPerson] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [report, setReport] = useState(false);
  const statuses = useStatuses(t.teamId, me);
  const assignments = useAssignments(t.teamId, true);

  if (!team) return <div className="empty"><div className="spinner" /></div>;

  const pending = t.members.filter((m) => m.status === "pending" && mine.some((o) => o.id === m.officeId));
  const personM = person ? t.members.find((m) => m.uid === person) : null;
  if (personM) return <MemberDay t={t} m={personM} status={statuses[personM.uid]} today={today} onBack={() => setPerson(null)} />;
  if (report) return <Report t={t} today={today} statuses={statuses} onBack={() => setReport(false)} />;
  if (assigning) return <AssignForm t={t} today={today} onDone={() => { setAssigning(false); setSection("assigned"); }} />;

  const officeSwitch = mine.length > 1 && (
    <div className="seg">
      {mine.map((o) => <button key={o.id} className={o.id === office?.id ? "on" : ""} onClick={() => { setOfficeId(o.id); setOpen(null); }}>{o.name}</button>)}
    </div>
  );
  const sectionTabs = (
    <div className="seg sections">
      <button className={section === "today" ? "on" : ""} onClick={() => setSection("today")}>Today</button>
      <button className={section === "assigned" ? "on" : ""} onClick={() => setSection("assigned")}>Assigned</button>
      <button className={section === "news" ? "on" : ""} onClick={() => setSection("news")}>News</button>
      {orgTab && <button className={section === "people" ? "on" : ""} onClick={() => setSection("people")}>Org</button>}
      <button className={section === "members" ? "on" : ""} onClick={() => setSection("members")}>
        Members{pending.length > 0 && <span className="dot inline-dot">{pending.length}</span>}
      </button>
    </div>
  );

  if (section === "today") {
    const people = office ? t.members.filter((m) => m.status === "active" && m.officeId === office.id && m.uid !== uid) : [];
    return (
      <div className="settings team">
        {sectionTabs}
        {officeSwitch}
        {office ? <Dashboard t={t} office={office} members={people} statuses={statuses} today={today} onOpen={setPerson} />
          : <p className="muted">No offices yet.</p>}
        <button className="report-link" onClick={() => setReport(true)}>
          📊 {parseDay(today).getDay() === 1 ? "Last week's report is ready" : "Weekly report"}
        </button>
        <Leaderboard t={t} uid={uid} today={today} />
      </div>
    );
  }
  if (section === "people" && orgTab) return <SponsorView t={t} today={today} header={sectionTabs} />;
  if (section === "news") {
    return (
      <div className="settings team">
        {sectionTabs}
        <News t={t} today={today} announcements={announcements} events={events} />
      </div>
    );
  }
  if (section === "assigned") {
    return (
      <div className="settings team">
        {sectionTabs}
        <AssignedList t={t} list={assignments} today={today} onNew={() => setAssigning(true)} />
      </div>
    );
  }

  const officeName = (id: string | null) => t.offices.find((o) => o.id === id)?.name ?? "";
  const inOffice = (o: Office) => t.members.filter((m) => m.status === "active" && m.officeId === o.id)
    .sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "leader" ? -1 : 1));

  return (
    <div className="settings team">
      {sectionTabs}
    <>
      {pending.length > 0 && (
        <>
          <h2>Waiting for approval ({pending.length})</h2>
          <div className="card-group">
            {pending.map((m) => (
              <div className="row" key={m.uid}>
                <Avatar uid={m.uid} name={m.name} className="big" />
                <span className="member-name">
                  <b>{m.name}</b> wants to join {officeName(m.officeId)}
                  <div className="muted small">Asked {new Date(m.joinedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</div>
                </span>
                <span className="inline">
                  <button onClick={() => { if (confirm(`Decline ${m.name}'s request?`)) removeMember(team.id, m.uid); }}>Decline</button>
                  <button className="primary" onClick={() => approve(team.id, m.uid)}>Approve</button>
                </span>
              </div>
            ))}
          </div>
          <p className="muted small">Approve only people you know. Names can be anything, so check with them if you're not sure.</p>
        </>
      )}

      {officeSwitch}

      {office && (
        <>
          <h2>{office.name} · {inOffice(office).length} {inOffice(office).length === 1 ? "member" : "members"}</h2>
          <div className="card-group">
            {inOffice(office).length === 0 && <div className="row"><span className="muted">No one yet. Share the invite code below.</span></div>}
            {inOffice(office).map((m) => (
              <MemberRow key={m.uid} m={m} t={t} me={uid} owner={owner} open={open === m.uid} onToggle={() => setOpen(open === m.uid ? null : m.uid)} />
            ))}
          </div>
          <Invites uid={uid} t={t} office={office} owner={owner} />
        </>
      )}

      {owner && (
        <>
          <h2>Team settings</h2>
          {showSettings ? <TeamSettingsForm t={t} uid={uid} onDone={() => setShowSettings(false)} /> : (
            <div className="card-group">
              <div className="row">
                <span>
                  {team.name}
                  <div className="muted small">👑 {team.ownerName} · {team.ownerTitle}</div>
                  <div className="muted small">{t.offices.map((o) => `⭐ ${o.leaderTitle}`).join(" · ")}</div>
                </span>
                <button onClick={() => setShowSettings(true)}>Edit</button>
              </div>
            </div>
          )}
          <p className="muted small">Only you can change these. Firebase enforces it, so a changed app can't either.</p>
        </>
      )}
    </>
    </div>
  );
}

function MemberRow({ m, t, me, owner, open, onToggle }: { m: Member; t: TeamState; me: string; owner: boolean; open: boolean; onToggle: () => void }) {
  const team = t.team!;
  const badge = badgeFor(m, team, t.offices);
  const phone = useContact(team.id, open ? m.uid : null);
  const office = t.offices.find((o) => o.id === m.officeId);
  // Leaders see a WhatsApp button under the names of the people they lead.
  const canSeeNumbers = isLeader(t.me) && (t.me!.role === "owner" || t.me!.officeId === m.officeId);
  const canRemove = m.uid !== me && (owner || m.role === "member");
  const [busy, setBusy] = useState(false);
  const act = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); } catch (e) { alert(String(e)); } setBusy(false); };

  return (
    <div className={`member ${open ? "open" : ""}`}>
      <div className="row member-head" {...rowButton(onToggle)}>
        <Avatar uid={m.uid} name={m.name} />
        <span className="member-name">
          {m.name}{m.uid === me ? " (you)" : ""}
          {badge && <div><span className="badge">{badge}</span></div>}
          {canSeeNumbers && m.uid !== me && <div><WhatsAppChip teamId={team.id} m={m} /></div>}
        </span>
        <span className="muted">{open ? "▴" : "▾"}</span>
      </div>
      {open && (
        <div className="member-body">
          <div className="muted small">
            <SponsorAdmin t={t} m={m} />
            Free day: {FREE_DAYS.find((f) => f.id === m.freeDay)?.label}
            {m.birthday ? ` · Birthday: ${birthdayLabel(m.birthday)}` : ""}
            {` · Joined ${new Date(m.joinedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`}
          </div>
          <div className="actions wrap">
            {phone && m.uid !== me && <button onClick={() => openExternal(whatsappLink(`Hi ${m.name.split(" ")[0]}, `, phone))}>WhatsApp</button>}
            {owner && m.role === "member" && office && (
              <button disabled={busy} onClick={() => { if (confirm(`Make ${m.name} ${office.leaderTitle}? They'll see and approve everyone in ${office.name}.`)) act(() => setRole(team.id, m.uid, "leader", office.id)); }}>
                Make {office.leaderTitle}
              </button>
            )}
            {owner && m.role === "leader" && office && (
              <button disabled={busy} onClick={() => { if (confirm(`Remove ${m.name}'s ${office.leaderTitle} role? They stay in ${office.name} as a member.`)) act(() => setRole(team.id, m.uid, "member", office.id)); }}>
                Remove leader role
              </button>
            )}
            {owner && t.offices.length > 1 && (
              <select value="" disabled={busy} onChange={(e) => {
                const to = t.offices.find((o) => o.id === e.target.value);
                if (to && confirm(`Move ${m.name} to ${to.name}?${m.role === "leader" ? " They'll become a member there." : ""}`)) act(() => setRole(team.id, m.uid, "member", to.id));
              }}>
                <option value="">Move to…</option>
                {t.offices.filter((o) => o.id !== m.officeId).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            )}
            {canRemove && (
              <button className="danger" disabled={busy} onClick={() => { if (confirm(`Remove ${m.name} from the team? Leaders will no longer see their lists. Their own tasks stay with them.`)) act(() => removeMember(team.id, m.uid, t.members)); }}>
                Remove
              </button>
            )}
          </div>
          {phone === "" && m.uid !== me && <div className="muted small">No WhatsApp number added.</div>}
        </div>
      )}
    </div>
  );
}

function ShareCode({ code, text, note }: { code: string; text: string; note: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="share-code">
      <div className="code">{code}</div>
      <div className="muted small">{note}</div>
      <div className="actions wrap">
        <button onClick={async () => { if (await copyText(text)) { setCopied(true); setTimeout(() => setCopied(false), 1500); } }}>{copied ? "Copied ✓" : "Copy message"}</button>
        <button className="primary" onClick={() => openExternal(whatsappLink(text))}>Share on WhatsApp</button>
      </div>
    </div>
  );
}

function Invites({ uid, t, office, owner }: { uid: string; t: TeamState; office: Office; owner: boolean }) {
  const team = t.team!;
  const [leaderCode, setLeaderCode] = useState<{ office: string; code: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); } catch (e) { alert(String(e)); } setBusy(false); };
  const hasLeader = t.members.some((m) => m.status === "active" && m.role === "leader" && m.officeId === office.id);

  return (
    <>
      <h2>Invite to {office.name}</h2>
      <div className="card-group pad">
        {office.memberCode ? (
          <ShareCode code={office.memberCode} text={memberInviteText(team, office, office.memberCode)}
            note={`Post this in ${office.name}'s WhatsApp group. Anyone who uses it waits for your approval.`} />
        ) : <p className="muted">No member code yet.</p>}
        <div className="actions">
          <button disabled={busy} onClick={() => { if (confirm("Make a new code? The current one stops working (people already in the team aren't affected).")) run(() => resetMemberCode(uid, team, office)); }}>
            New code
          </button>
        </div>
      </div>

      {owner && (
        <div className="card-group pad">
          <b>{office.leaderTitle}</b>
          {leaderCode?.office === office.id ? (
            <ShareCode code={leaderCode.code} text={leaderInviteText(team, office, leaderCode.code)}
              note={`Send this privately to the person only. It works once, joins them straight in as ${office.leaderTitle}, and expires in ${LEADER_INVITE_DAYS} days.`} />
          ) : (
            <>
              <p className="muted small">
                {hasLeader ? `${office.name} has a team leader. ` : ""}
                Invite someone new as {office.leaderTitle}, or open a member above and tap “Make {office.leaderTitle}”.
              </p>
              <div className="actions">
                <button disabled={busy} onClick={() => run(async () => setLeaderCode({ office: office.id, code: await createLeaderInvite(uid, team, office) }))}>
                  Invite team leader
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}

function TeamSettingsForm({ t, uid, onDone }: { t: TeamState; uid: string; onDone: () => void }) {
  const team = t.team!;
  const [name, setName] = useState(team.name);
  const [ownerName, setOwnerName] = useState(team.ownerName);
  const [ownerTitle, setOwnerTitle] = useState(team.ownerTitle);
  const [deadline, setDeadline] = useState(team.checkInDeadline ?? "12:00");
  const [twelve, setTwelve] = useState(team.twelveStart ?? DEFAULT_TEAM_START);
  const [offices, setOffices] = useState(t.offices.map((o) => ({ id: o.id, name: o.name, leaderTitle: o.leaderTitle })));
  const [newOffice, setNewOffice] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const save = async () => {
    if (![name, ownerName, ownerTitle, ...offices.flatMap((o) => [o.name, o.leaderTitle])].every((s) => s.trim())) return setErr("Fill in every field.");
    setBusy(true);
    try {
      await updateTeam(team.id, { name: name.trim(), ownerName: ownerName.trim(), ownerTitle: ownerTitle.trim(), checkInDeadline: deadline, twelveStart: twelve });
      for (const o of offices) {
        const was = t.offices.find((x) => x.id === o.id)!;
        if (was.name !== o.name.trim() || was.leaderTitle !== o.leaderTitle.trim()) await updateOffice(team.id, o.id, { name: o.name.trim(), leaderTitle: o.leaderTitle.trim() });
      }
      if (newOffice.trim()) await addOffice(uid, team, newOffice, t.offices.length);
      onDone();
    } catch (e) {
      setErr(String(e));
      setBusy(false);
    }
  };

  return (
    <div className="card-group pad">
      <div className="form">
        <label><span>Team name</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label><span>Your name</span><input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} /></label>
        <label><span>Your title (on your 👑 badge)</span><input value={ownerTitle} onChange={(e) => setOwnerTitle(e.target.value)} /></label>
        <label>
          <span>Daily check-in deadline</span>
          <select value={deadline} onChange={(e) => setDeadline(e.target.value)}>
            {["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00"].map((d) => <option key={d} value={d}>{deadlineLabel(d)}</option>)}
          </select>
          <div className="muted small">Members get a reminder an hour before ({deadlineLabel(`${String(Math.floor(minutesOf(deadline) / 60) - 1).padStart(2, "0")}:00`)}).</div>
        </label>
        <label>
          <span>12-week goals start</span>
          <input type="date" value={twelve} step={7} onChange={(e) => e.target.value && setTwelve(weekOf(e.target.value))} />
          <div className="muted small">
            {new Date(twelve + "T12:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}.
            Then every 12 weeks: {nextStarts(twelve, 4).map((d) => new Date(d + "T12:00").toLocaleDateString(undefined, { day: "numeric", month: "short" })).join(" · ")}.
            Everyone who started earlier is moved to this date, with their goals and progress kept.
          </div>
        </label>
        {offices.map((o, i) => (
          <div key={o.id} className="office-edit">
            <label><span>Office name</span><input value={o.name} onChange={(e) => setOffices(offices.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></label>
            <label><span>Its leader's title (on the ⭐ badge)</span><input value={o.leaderTitle} onChange={(e) => setOffices(offices.map((x, j) => (j === i ? { ...x, leaderTitle: e.target.value } : x)))} /></label>
          </div>
        ))}
        <label><span>Add an office (optional)</span><input value={newOffice} placeholder={`Office ${t.offices.length + 1}`} onChange={(e) => setNewOffice(e.target.value)} /></label>
      </div>
      {err && <p className="error">{err}</p>}
      <div className="actions">
        <button onClick={onDone}>Cancel</button>
        <button className="primary" disabled={busy} onClick={save}>Save</button>
      </div>
      <HandOver t={t} onDone={onDone} />
    </div>
  );
}

/** Hand the overall leader role to someone else (for example when the leadership changes). */
function HandOver({ t, onDone }: { t: TeamState; onDone: () => void }) {
  const me = t.me!;
  const team = t.team!;
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const [newName, setNewName] = useState("");
  const [myRole, setMyRole] = useState<"leader" | "member">("member");
  const [myOffice, setMyOffice] = useState(t.offices[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const people = t.members.filter((m) => m.status === "active" && m.uid !== me.uid).sort((a, b) => a.name.localeCompare(b.name));
  const target = people.find((m) => m.uid === to);
  const office = t.offices.find((o) => o.id === myOffice);
  const currentLeader = t.members.find((m) => m.role === "leader" && m.officeId === myOffice && m.status === "active" && m.uid !== to);
  if (!open) return <button className="link danger-link handover-link" onClick={() => setOpen(true)}>Hand over the overall leader role…</button>;
  const go = async () => {
    if (!target || !office) return setErr("Choose who takes over, and your office.");
    if (!confirm(`Make ${target.name} the overall team leader of ${team.name}? You'll become ${myRole === "leader" ? office.leaderTitle : `a member of ${office.name}`}, and only ${target.name.split(" ")[0]} can undo this.`)) return;
    setBusy(true); setErr("");
    try { await handOver(t.teamId!, me, target, newName, myRole, myOffice); onDone(); }
    catch (e) { setErr(`Couldn't hand over: ${e instanceof Error ? e.message : e}`); setBusy(false); }
  };
  return (
    <div className="handover form">
      <h3>Hand over the overall leader role</h3>
      <p className="muted small">The new overall leader gets everything you can do now: all offices, team settings and leader roles.</p>
      <label><span>New overall leader</span>
        <select value={to} onChange={(e) => { setTo(e.target.value); setNewName(people.find((m) => m.uid === e.target.value)?.name ?? ""); }}>
          <option value="">Choose a person…</option>
          {people.map((m) => <option key={m.uid} value={m.uid}>{m.name} · {t.offices.find((o) => o.id === m.officeId)?.name ?? ""}</option>)}
        </select>
      </label>
      {target && <label><span>Their name as shown to the team</span><input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Mrs. Ada Bello" /></label>}
      <label><span>Your office afterwards</span>
        <select value={myOffice} onChange={(e) => setMyOffice(e.target.value)}>{t.offices.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
      </label>
      <div className="seg small">
        <button className={myRole === "member" ? "on" : ""} onClick={() => setMyRole("member")}>Member</button>
        <button className={myRole === "leader" ? "on" : ""} onClick={() => setMyRole("leader")}>{office?.leaderTitle ?? "Office leader"}</button>
      </div>
      {myRole === "leader" && currentLeader && <p className="muted small">{currentLeader.name} is already {office?.leaderTitle}; you'd both lead {office?.name}.</p>}
      {err && <p className="error">{err}</p>}
      <div className="actions">
        <button onClick={() => setOpen(false)}>Cancel</button>
        <button className="danger" disabled={busy || !target} onClick={go}>Hand over</button>
      </div>
    </div>
  );
}

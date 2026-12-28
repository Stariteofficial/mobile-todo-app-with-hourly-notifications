import { Avatar } from "./Avatar";
import { useState } from "react";
import {
  FREE_DAYS, Member, Office, TeamState, addOffice, approve, badgeFor, birthdayLabel, copyText, createLeaderInvite,
  leaderInviteText, memberInviteText, officesLedBy, openExternal, removeMember, resetMemberCode, setRole, updateOffice,
  updateTeam, isLeader, useAssignments, useContact, useStatuses, whatsappLink, LEADER_INVITE_DAYS, handOver,
} from "../../team";
import {
  CheckState, DEFAULT_TEAM_START, MemberStatus, checkState, deadlineLabel, downlineOf, firstName, isBirthday, minutesOf, nextStarts, parseDay, weekOf,
} from "../../logic";
import { FollowUp, WhatsAppChip, missedFor, rowButton, stateText } from "./Dashboard";
import { MemberDay } from "./MemberDay";
import { AssignForm, AssignedList } from "./Assign";
import { News, PostForm } from "./News";
import { Report } from "./Report";
import { Leaderboard } from "./Leaderboard";
import { ORG_MODE, OrgTree, SponsorAdmin, useMyPeople } from "./Sponsor";
import { Announcement, TeamEvent, useStatusesOf } from "../../team";

type Section = "today" | "people" | "news";
const VIEW_KEY = "lumitrack.peopleView";
const OFFICE_KEY = "lumitrack.teamOffice";
type Filter = "none" | "late" | "away" | null;

/**
 * The Team tab, for leaders and for members who sponsor people: Today (who needs attention, check-ins,
 * what you sent), People (the tree or a list, with search and join requests) and News. One + button holds
 * every action, and tapping anyone opens the same card.
 */
export function TeamView({ uid, t, today, announcements, events }: { uid: string; t: TeamState; today: string; announcements: Announcement[]; events: TeamEvent[] }) {
  const me = t.me!;
  const team = t.team;
  const owner = me.role === "owner";
  const leader = isLeader(me);
  const mine = officesLedBy(me, t.offices);
  const myPeople = useMyPeople(t).map((p) => p.m);
  const [section, setSection] = useState<Section>("today");
  const [officeF, setOfficeFState] = useState(() => localStorage.getItem(OFFICE_KEY) ?? "all");
  const setOfficeF = (v: string) => { setOfficeFState(v); localStorage.setItem(OFFICE_KEY, v); };
  const [view, setViewState] = useState<"tree" | "list">(() => (localStorage.getItem(VIEW_KEY) === "list" ? "list" : "tree"));
  const setView = (v: "tree" | "list") => { setViewState(v); localStorage.setItem(VIEW_KEY, v); };
  const [orgMode, setOrgModeState] = useState<"mine" | "team">(() => (owner && localStorage.getItem(ORG_MODE) !== "mine" ? "team" : "mine"));
  const setOrgMode = (v: "mine" | "team") => { setOrgModeState(v); localStorage.setItem(ORG_MODE, v); };
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>(null);
  const [card, setCard] = useState<string | null>(null);
  const [person, setPerson] = useState<string | null>(null);
  const [sending, setSending] = useState<string[] | null>(null);
  const [posting, setPosting] = useState<"announcement" | "event" | null>(null);
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState(false);
  const [requests, setRequests] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const leaderStatuses = useStatuses(t.teamId, me);
  const outside = owner ? [] : myPeople.filter((m) => !mine.some((o) => o.id === m.officeId)).map((m) => m.uid);
  const extraStatuses = useStatusesOf(t.teamId, outside);
  const statuses = { ...extraStatuses, ...leaderStatuses };
  const assignments = useAssignments(t.teamId, leader, me.uid);

  if (!team) return <div className="empty"><div className="spinner" /></div>;

  const active = t.members.filter((m) => m.status === "active");
  const byId = (u: string) => active.find((m) => m.uid === u);
  const officeName = (id: string | null) => t.offices.find((o) => o.id === id)?.name ?? "";
  const pending = leader ? t.members.filter((m) => m.status === "pending" && mine.some((o) => o.id === m.officeId)) : [];
  const leads = (m: Member) => leader && mine.some((o) => o.id === m.officeId);
  const isMine = (m: Member) => myPeople.some((x) => x.uid === m.uid);
  const canSee = (m: Member) => m.uid !== uid && (owner || leads(m) || isMine(m));
  const sponsees = (preset: string[]) => (leader && preset.every((u) => { const m = byId(u); return m && leads(m); }) ? undefined : myPeople);

  // Full-screen pages.
  const personM = person ? byId(person) : null;
  if (personM) return <MemberDay t={t} m={personM} status={statuses[personM.uid]} today={today} onBack={() => setPerson(null)} />;
  if (report) return <Report t={t} today={today} statuses={statuses} sponsees={leader ? undefined : myPeople} onBack={() => setReport(false)} />;
  if (sending) return <AssignForm t={t} today={today} preset={sending} sponsees={sponsees(sending)} onDone={() => setSending(null)} />;
  if (posting) return <PostForm t={t} kind={posting} today={today} onDone={() => setPosting(null)} />;

  // Who's on Today: the offices you lead (the owner can filter by office), plus your own people.
  const chips = owner && t.offices.length > 1;
  const office = chips && officeF !== "all" ? t.offices.find((o) => o.id === officeF) ?? null : null;
  const shownOffices = office ? [office] : mine;
  const scope = [
    ...(leader ? active.filter((m) => m.uid !== uid && shownOffices.some((o) => o.id === m.officeId)) : []),
    ...(office ? [] : myPeople.filter((m) => !(leader && mine.some((o) => o.id === m.officeId)))),
  ];
  const deadline = team.checkInDeadline ?? "12:00";
  const rows = scope.map((m) => {
    const s = statuses[m.uid];
    return { m, s, st: checkState(s, today, deadline, m.freeDay), missed: missedFor(m, s, today) };
  });
  const notIn = rows.filter((r) => r.st === "none");
  const late = rows.filter((r) => r.st === "late");
  const away = rows.filter((r) => r.missed >= 3 && (r.st === "none" || r.st === "free"));
  const bdays = scope.filter((m) => isBirthday(m.birthday, today));
  const expected = rows.filter((r) => r.st !== "free").length;
  const checkedIn = rows.filter((r) => ["in", "late", "out"].includes(r.st)).length;
  const order: CheckState[] = ["none", "late", "in", "out", "free", "empty"];
  const listed = (filter === "none" ? notIn : filter === "late" ? late : filter === "away" ? away : rows)
    .sort((a, b) => order.indexOf(a.st) - order.indexOf(b.st) || a.m.name.localeCompare(b.m.name));
  const sent = leader ? assignments : assignments.filter((a) => a.by === me.uid && a.recipients.some((r) => isMine({ uid: r } as Member)));

  const tabs = (
    <div className="seg sections three">
      {(["today", "people", "news"] as Section[]).map((x) => (
        <button key={x} className={section === x ? "on" : ""} onClick={() => { setSection(x); setFilter(null); window.scrollTo(0, 0); }}>
          {x === "today" ? "Today" : x === "people" ? "People" : "News"}
          {x === "people" && pending.length > 0 && <span className="dot inline-dot">{pending.length}</span>}
        </button>
      ))}
    </div>
  );

  const pill = (on: boolean, cls: string, text: string, onClick: () => void) => (
    <button className={`attn-pill ${cls} ${on ? "on" : ""}`} onClick={onClick}>{text}</button>
  );

  return (
    <div className="settings team hub">
      {tabs}

      {section === "today" && (
        <>
          {chips && (
            <div className="office-chips">
              {[{ id: "all", name: "All" }, ...t.offices].map((o) => (
                <button key={o.id} className={(officeF === o.id || (o.id === "all" && !office)) ? "on" : ""} onClick={() => { setOfficeF(o.id); setFilter(null); }}>{o.name}</button>
              ))}
            </div>
          )}
          <div className="attn">
            <div className="attn-title">Needs attention</div>
            <div className="attn-pills">
              {notIn.length > 0 && pill(filter === "none", "grey", `${notIn.length} not checked in`, () => setFilter(filter === "none" ? null : "none"))}
              {late.length > 0 && pill(filter === "late", "orange", `${late.length} late`, () => setFilter(filter === "late" ? null : "late"))}
              {away.length > 0 && pill(filter === "away", "red", `⚠ ${away.length} away 3+ days`, () => setFilter(filter === "away" ? null : "away"))}
              {pending.length > 0 && pill(false, "red", `${pending.length} join ${pending.length === 1 ? "request" : "requests"}`, () => { setSection("people"); setRequests(true); })}
              {bdays.map((m) => <span key={m.uid}>{pill(false, "yellow", `🎂 ${firstName(m.name)} today`, () => setCard(m.uid))}</span>)}
              {!notIn.length && !late.length && !away.length && !pending.length && !bdays.length && <span className="muted small">✅ All good. Nothing needs you right now.</span>}
            </div>
          </div>

          {parseDay(today).getDay() === 1 && (
            <button className="report-link" onClick={() => setReport(true)}>📊 Last week's report is ready</button>
          )}

          <div className="sec-head">
            <span>{filter === "none" ? "Not checked in" : filter === "late" ? "Late" : filter === "away" ? "No check-in for 3+ days" : `Checked in · ${checkedIn} of ${expected}`}</span>
            {filter ? <button className="link" onClick={() => setFilter(null)}>Show all</button> : <span className="muted">by {deadlineLabel(deadline)}</span>}
          </div>
          {filter === "away" && away.map((r) => <FollowUp key={r.m.uid} teamId={t.teamId!} m={r.m} days={r.missed} />)}
          <div className="card-group">
            {listed.length === 0 && <div className="row"><span className="muted">{scope.length ? "No one here." : leader ? "No members yet. Share your invite code from People." : "No one yet."}</span></div>}
            {listed.map(({ m, s, st }) => {
              const fresh = s?.day === today;
              return (
                <div key={m.uid} className="row dash-row" {...rowButton(() => setCard(m.uid))}>
                  <Avatar uid={m.uid} name={m.name} />
                  <span className="member-name">
                    {m.name} {badgeFor(m, team, t.offices) && <span className="badge">{badgeFor(m, team, t.offices)}</span>}
                    <div className={`small state-${st}`}>{stateText(st, s)}{fresh && s!.total > 0 ? ` · ${s!.done} of ${s!.total} done` : ""}</div>
                  </span>
                  <WhatsAppChip teamId={t.teamId!} m={m} />
                </div>
              );
            })}
          </div>

          <div className="sec-head"><span>Sent by you</span></div>
          <AssignedList t={t} list={sent} today={today} limit={3} />
          {leader && <Leaderboard t={t} uid={uid} today={today} />}
        </>
      )}

      {section === "people" && (
        <>
          {pending.length > 0 && (
            requests ? (
              <>
                <div className="sec-head"><span>Waiting for approval · {pending.length}</span><button className="link" onClick={() => setRequests(false)}>Hide</button></div>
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
            ) : (
              <div className="req-banner">
                <span><b>{pending.length} {pending.length === 1 ? "person wants" : "people want"} to join</b></span>
                <button className="primary" onClick={() => setRequests(true)}>Review</button>
              </div>
            )
          )}
          <div className="search-box">
            <span aria-hidden="true">🔍</span>
            <input value={search} placeholder={leader ? "Search by name" : "Search your organization"} onChange={(e) => setSearch(e.target.value)} />
            {search && <button className="icon-btn" aria-label="Clear" onClick={() => setSearch("")}>✕</button>}
          </div>
          <div className="people-switches">
            <div className="seg small"><button className={view === "tree" ? "on" : ""} onClick={() => setView("tree")}>Tree</button><button className={view === "list" ? "on" : ""} onClick={() => setView("list")}>List</button></div>
            {owner && view === "tree" && (
              <div className="seg small"><button className={orgMode === "team" ? "on" : ""} onClick={() => setOrgMode("team")}>Whole team</button><button className={orgMode === "mine" ? "on" : ""} onClick={() => setOrgMode("mine")}>Mine</button></div>
            )}
          </div>

          {view === "tree" ? (
            <OrgTree key={orgMode} t={t} today={today} mode={owner ? orgMode : "mine"} statuses={statuses} onPick={setCard} search={search} />
          ) : leader ? (
            <>
              {mine.map((o) => {
                const q = search.trim().toLowerCase();
                const people = active.filter((m) => m.officeId === o.id && (!q || m.name.toLowerCase().includes(q)))
                  .sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "leader" ? -1 : 1));
                if (q && !people.length) return null;
                return (
                  <div key={o.id}>
                    <h2>{o.name} · {people.length} {people.length === 1 ? "member" : "members"}</h2>
                    <div className="card-group">
                      {people.length === 0 && <div className="row"><span className="muted">No one yet. Share the invite code below.</span></div>}
                      {people.map((m) => <MemberRow key={m.uid} m={m} t={t} me={uid} owner={owner} open={open === m.uid} onToggle={() => setOpen(open === m.uid ? null : m.uid)} />)}
                    </div>
                    {!q && <Invites uid={uid} t={t} office={o} owner={owner} />}
                  </div>
                );
              })}
            </>
          ) : (
            <div className="card-group">
              {myPeople.filter((m) => !search.trim() || m.name.toLowerCase().includes(search.trim().toLowerCase())).map((m) => (
                <div key={m.uid} className="row dash-row" {...rowButton(() => setCard(m.uid))}>
                  <Avatar uid={m.uid} name={m.name} />
                  <span className="member-name">{m.name}<div className="muted small">Sponsor: {m.sponsorUid === uid ? "You" : byId(m.sponsorUid ?? "")?.name ?? ""}</div></span>
                  <span className="muted">›</span>
                </div>
              ))}
            </div>
          )}
          <button className="report-link" onClick={() => setReport(true)}>📊 Reports</button>
        </>
      )}

      {section === "news" && <News t={t} today={today} announcements={announcements} events={events} readOnly={!leader} />}

      <button className="fab" aria-label={leader ? "Send, post or add" : "Send a task or goal"} onClick={() => (leader ? setMenu(true) : setSending([]))}>+</button>

      {menu && (
        <div className="sheet-back" onClick={() => setMenu(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <button className="menu-item" onClick={() => { setMenu(false); setSending([]); }}><i>✅</i><span><b>Send a task or goal</b><small>To one person, an office or everyone</small></span></button>
            <button className="menu-item" onClick={() => { setMenu(false); setPosting("announcement"); }}><i>📣</i><span><b>Post news</b><small>An announcement with “Got it”</small></span></button>
            <button className="menu-item" onClick={() => { setMenu(false); setPosting("event"); }}><i>📅</i><span><b>Add an event</b><small>A meeting or deadline</small></span></button>
          </div>
        </div>
      )}

      {card && byId(card) && (
        <PersonCard t={t} m={byId(card)!} me={uid} status={statuses[card]} today={today} canSee={canSee(byId(card)!)}
          onClose={() => setCard(null)} onView={() => { setPerson(card); setCard(null); }} onSend={() => { setSending([card]); setCard(null); }} />
      )}
    </div>
  );
}

/** The same card for a person wherever you tap them: how they're doing, and WhatsApp, View day, Send task. */
function PersonCard({ t, m, me, status, today, canSee, onClose, onView, onSend }: {
  t: TeamState; m: Member; me: string; status: MemberStatus | undefined; today: string; canSee: boolean;
  onClose: () => void; onView: () => void; onSend: () => void;
}) {
  const st = checkState(status, today, t.team?.checkInDeadline ?? "12:00", m.freeDay);
  const missed = missedFor(m, status, today);
  const sponsor = m.sponsorStatus === "accepted" && m.sponsorUid ? t.members.find((x) => x.uid === m.sponsorUid) : null;
  const office = t.offices.find((o) => o.id === m.officeId)?.name;
  const people = downlineOf(m.uid, t.members.filter((x) => x.status === "active")).length;
  const RINGS: Record<string, string> = { out: "#22A06B", in: "#0E7C86", late: "#E8833A" };
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet person-card" onClick={(e) => e.stopPropagation()}>
        <span className="org-circle big" style={{ borderColor: RINGS[st] ?? "#B8C0C4" }}><Avatar uid={m.uid} name={m.name} className="fill" /></span>
        <div className="org-name">{m.uid === me ? "You" : m.name}</div>
        <div className="muted small center">
          {[m.uid === me ? "" : missed >= 3 && st === "none" ? `No check-in for ${missed} days` : stateText(st, status) || "Not checked in",
            office, sponsor ? `Sponsor: ${sponsor.uid === me ? "You" : sponsor.name}` : "", people ? `${people} in their organization` : ""].filter(Boolean).join(" · ")}
        </div>
        <div className="org-actions">
          {m.uid !== me && <WhatsAppChip teamId={t.teamId!} m={m} />}
          {canSee && <button className="primary" onClick={onView}>View day</button>}
          {canSee && <button onClick={onSend}>Send task</button>}
          <button onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

/** Settings → Team settings (the owner only): the team's name, titles, check-in time, offices and 12-week start. */
export function OwnerTeamSettings({ t, uid }: { t: TeamState; uid: string }) {
  const team = t.team;
  const [editing, setEditing] = useState(false);
  if (!team || t.me?.role !== "owner") return null;
  return (
    <>
      <h2>Team settings</h2>
      {editing ? <TeamSettingsForm t={t} uid={uid} onDone={() => setEditing(false)} /> : (
        <div className="card-group">
          <div className="row">
            <span>
              {team.name}
              <div className="muted small">👑 {team.ownerName} · {team.ownerTitle}</div>
              <div className="muted small">{t.offices.map((o) => `⭐ ${o.leaderTitle}`).join(" · ")}</div>
            </span>
            <button onClick={() => setEditing(true)}>Edit</button>
          </div>
        </div>
      )}
      <p className="muted small">Only you can change these. Firebase enforces it, so a changed app can't either.</p>
    </>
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

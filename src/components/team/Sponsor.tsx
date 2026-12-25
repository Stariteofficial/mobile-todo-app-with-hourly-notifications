// Sponsors: each member can have one sponsor (the person who brought them in), added with the sponsor's code.
// Once the sponsor accepts, they and everyone above them in the line can see the member's day and goals,
// send them tasks and goals, and WhatsApp them. Only the overall team leader can change a sponsor after that.
import { Avatar } from "./Avatar";
import { ReactNode, useEffect, useState } from "react";
import { MemberStatus, checkState, downlineOf, firstName, parseDay } from "../../logic";
import {
  Member, TeamState, acceptSponsee, askSponsor, cancelSponsor, copyText, isLeader, mySponsorCode, openExternal, setSponsor,
  sponsorCodeText, useAssignments, useStatusesOf, whatsappLink,
} from "../../team";
import { WhatsAppChip, initials, missedFor, stateText } from "./Dashboard";
import { MemberDay } from "./MemberDay";
import { AssignForm, AssignedList } from "./Assign";
import { Report } from "./Report";

const errText = (e: unknown) => (e instanceof Error ? e.message.replace(/^Firebase: /, "") : String(e));
const first = firstName;

/** The people below you in sponsor lines, nearest first. */
export function useMyPeople(t: TeamState): { m: Member; level: number }[] {
  const uid = t.me?.uid;
  if (!uid || t.me?.status !== "active") return [];
  return downlineOf(uid, t.members).flatMap(({ uid: u, level }) => {
    const m = t.members.find((x) => x.uid === u);
    return m ? [{ m, level }] : [];
  });
}

/** Settings → Team: your sponsor, and your own sponsor code. */
export function SponsorCard({ t }: { t: TeamState }) {
  const me = t.me!;
  const sponsor = me.sponsorUid ? t.members.find((m) => m.uid === me.sponsorUid) : null;
  const people = useMyPeople(t);
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState("");
  const [myCode, setMyCode] = useState(me.sponsorCode ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (me.sponsorCode) setMyCode(me.sponsorCode); }, [me.sponsorCode]);

  const run = async (f: () => Promise<unknown>) => {
    setErr(""); setBusy(true);
    try { await f(); } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  const add = () => run(async () => {
    const problem = await askSponsor(t, code);
    if (problem) setErr(problem); else { setAdding(false); setCode(""); }
  });
  const shareText = myCode ? sponsorCodeText(t.team?.name ?? "our team", me.name, myCode) : "";

  return (
    <>
      <h2>My sponsor</h2>
      <div className="card-group">
        {me.sponsorStatus === "accepted" && sponsor ? (
          <div className="row"><span>
            🤝 Your sponsor is <b>{sponsor.name}</b>
            <div className="muted small">They, and everyone above them, can see your tasks, goals and history, and send you tasks. Only {t.team?.ownerName ?? "the overall team leader"} can change your sponsor.</div>
          </span></div>
        ) : me.sponsorStatus === "pending" && sponsor ? (
          <div className="row">
            <span>⏳ Waiting for <b>{sponsor.name}</b> to accept<div className="muted small">Nothing is shared until they accept.</div></span>
            <button disabled={busy} onClick={() => run(() => cancelSponsor(t.teamId!, me.uid))}>Cancel</button>
          </div>
        ) : adding ? (
          <div className="row sponsor-add">
            <span>
              Enter your sponsor's code
              <input value={code} placeholder="e.g. K7P4-M3QX" autoFocus autoCapitalize="characters" onChange={(e) => setCode(e.target.value)} />
              <div className="muted small">Once they accept, your sponsor (and those above them) can see your day and send you tasks. After that, only {t.team?.ownerName ?? "the overall team leader"} can change it.</div>
            </span>
            <span className="inline">
              <button onClick={() => { setAdding(false); setErr(""); }}>Cancel</button>
              <button className="primary" disabled={busy || !code.trim()} onClick={add}>Add</button>
            </span>
          </div>
        ) : (
          <div className="row">
            <span>Add the person who brought you into the team, with their sponsor code.</span>
            <button className="primary" onClick={() => setAdding(true)}>Add my sponsor</button>
          </div>
        )}
        {err && <div className="error pad-x">{err}</div>}

        <div className="row">
          <span>
            My sponsor code
            {myCode ? <div className="sponsor-code">{myCode}</div> : null}
            <div className="muted small">
              Give it to people you bring into the team. You'll see their day once you accept.
              {people.length > 0 && ` You sponsor ${people.length} ${people.length === 1 ? "person" : "people"} (including theirs); see them in the Team tab.`}
            </div>
          </span>
          {!myCode && <button disabled={busy} onClick={() => run(async () => setMyCode(await mySponsorCode(t.teamId!, me)))}>Show my code</button>}
        </div>
        {myCode && (
          <div className="row">
            <span className="inline">
              <button onClick={async () => { setCopied(await copyText(shareText)); setTimeout(() => setCopied(false), 2000); }}>{copied ? "Copied ✓" : "Copy message"}</button>
              <button className="primary" onClick={() => openExternal(whatsappLink(shareText))}>Share on WhatsApp</button>
            </span>
          </div>
        )}
      </div>
    </>
  );
}

/** Today: "Ada wants you as their sponsor" → Accept / Decline. */
export function SponsorRequests({ t }: { t: TeamState }) {
  const me = t.me;
  const [busy, setBusy] = useState<string | null>(null);
  if (!me || me.status !== "active") return null;
  const asks = t.members.filter((m) => m.status === "active" && m.sponsorUid === me.uid && m.sponsorStatus === "pending");
  if (!asks.length) return null;
  const act = async (uid: string, f: () => Promise<unknown>) => { setBusy(uid); try { await f(); } catch (e) { alert(errText(e)); } setBusy(null); };
  return (
    <>
      {asks.map((m) => (
        <div key={m.uid} className="team-card sponsor-ask">
          <div className="tc-person">
            <Avatar uid={m.uid} name={m.name} className="big" />
            <div className="tc-title">🤝 {m.name} added you as their sponsor</div>
          </div>
          <div className="small">If you accept, you'll see their tasks, goals and history, and can send them tasks and goals. Everyone above you in your line will too.</div>
          <div className="actions">
            <button disabled={busy === m.uid} onClick={() => act(m.uid, () => cancelSponsor(t.teamId!, m.uid))}>Decline</button>
            <button className="primary" disabled={busy === m.uid} onClick={() => act(m.uid, () => acceptSponsee(t, m))}>Accept</button>
          </div>
        </div>
      ))}
    </>
  );
}

/**
 * Team tab → the organization: one person (or the whole team) at the top and the people they sponsored below,
 * as circles. Tap a circle to go a level down; the path at the top goes back up. Below it, a sponsor's weekly
 * report and the tasks they sent. The owner can switch between their own organization and the whole team.
 */
export function SponsorView({ t, today, header }: { t: TeamState; today: string; header?: ReactNode }) {
  const me = t.me!;
  const owner = me.role === "owner";
  const people = useMyPeople(t);
  const list = people.map((p) => p.m);
  const [mode, setModeState] = useState<"mine" | "team">(() => (owner && localStorage.getItem(ORG_MODE) === "team" ? "team" : "mine"));
  const setMode = (m: "mine" | "team") => { setModeState(m); localStorage.setItem(ORG_MODE, m); setFocus(null); };
  const [focus, setFocus] = useState<string | null>(null); // null = the top (you, or the whole team)
  const [person, setPerson] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [report, setReport] = useState(false);
  const active = t.members.filter((m) => m.status === "active");
  const shown = mode === "team" ? active : [me, ...list];
  const statuses = useStatusesOf(t.teamId, shown.map((m) => m.uid));
  const assignments = useAssignments(t.teamId, isLeader(me), me.uid);

  const personM = person ? active.find((m) => m.uid === person) : null;
  if (personM) return <MemberDay t={t} m={personM} status={statuses[personM.uid]} today={today} onBack={() => setPerson(null)} />;
  if (assigning) return <AssignForm t={t} today={today} sponsees={list} onDone={() => setAssigning(false)} />;
  if (report) return <Report t={t} today={today} statuses={statuses} sponsees={list} onBack={() => setReport(false)} />;

  const mine = assignments.filter((a) => a.by === me.uid && a.recipients.some((r) => list.some((m) => m.uid === r)));
  return (
    <div className="settings team">
      {header}
      {owner && (
        <div className="seg org-switch">
          <button className={mode === "mine" ? "on" : ""} onClick={() => setMode("mine")}>Mine</button>
          <button className={mode === "team" ? "on" : ""} onClick={() => setMode("team")}>Whole team</button>
        </div>
      )}
      <OrgTree t={t} today={today} mode={mode} focus={focus} setFocus={setFocus} statuses={statuses} onOpen={setPerson} />
      {mode === "mine" && people.length > 0 && (
        <>
          <button className="report-link" onClick={() => setReport(true)}>
            📊 {parseDay(today).getDay() === 1 ? "Last week's report is ready" : "Weekly report"}
          </button>
          <h2>Sent by you</h2>
          <AssignedList t={t} list={mine} today={today} onNew={() => setAssigning(true)} />
        </>
      )}
    </div>
  );
}

const ORG_MODE = "lumitrack.orgMode";
const TEAM = "__team__";
const RING: Record<string, string> = { out: "#22A06B", in: "#0E7C86", late: "#E8833A", none: "#B8C0C4", free: "#B8C0C4", empty: "#B8C0C4" };

function OrgTree({ t, today, mode, focus, setFocus, statuses, onOpen }: {
  t: TeamState; today: string; mode: "mine" | "team"; focus: string | null; setFocus: (u: string | null) => void;
  statuses: Record<string, MemberStatus>; onOpen: (uid: string) => void;
}) {
  const me = t.me!;
  const deadline = t.team?.checkInDeadline ?? "12:00";
  const active = t.members.filter((m) => m.status === "active");
  const byId = (u: string) => active.find((m) => m.uid === u);
  const linked = (m: Member) => m.sponsorStatus === "accepted" && !!m.sponsorUid && !!byId(m.sponsorUid);
  const kidsOf = (u: string) => active.filter((m) => linked(m) && m.sponsorUid === u).sort((a, b) => a.name.localeCompare(b.name));
  const under = (u: string) => downlineOf(u, active).length;
  const rootId = mode === "team" ? TEAM : me.uid;
  const at = focus && (focus === TEAM || byId(focus)) ? focus : rootId;

  // The path from the top to the circle in focus.
  const path: string[] = [];
  for (let u: string | undefined = at; u && u !== rootId; u = byId(u)?.sponsorStatus === "accepted" ? byId(u)?.sponsorUid ?? undefined : undefined) {
    path.unshift(u);
    if (path.length > 100) break;
    if (mode === "team" && !linked(byId(u)!)) break;
  }
  path.unshift(rootId);

  const state = (m: Member) => checkState(statuses[m.uid], today, deadline, m.freeDay);
  const warn = (m: Member) => state(m) === "none" && missedFor(m, statuses[m.uid], today) >= 3;
  const label = (u: string) => (u === TEAM ? t.team?.name ?? "Team" : u === me.uid ? "You" : first(byId(u)?.name ?? ""));

  const tops = active.filter((m) => !linked(m) && under(m.uid) > 0).sort((a, b) => under(b.uid) - under(a.uid));
  const loose = active.filter((m) => !linked(m) && under(m.uid) === 0 && m.role !== "owner");
  const kids = at === TEAM ? tops : kidsOf(at);
  const focusM = at === TEAM ? null : byId(at)!;

  const inScope = at === TEAM ? active : focusM ? [focusM, ...downlineOf(focusM.uid, active).map((d) => byId(d.uid)!)] : [];
  const checkedIn = inScope.filter((m) => ["in", "late", "out"].includes(state(m))).length;
  const summary = at === TEAM
    ? `${active.length} members · ${tops.length} ${tops.length === 1 ? "organization" : "organizations"} · ${inScope.length - checkedIn} not checked in`
    : `${at === me.uid ? "You" : first(focusM!.name)} · ${under(at)} ${under(at) === 1 ? "person" : "people"}${at === me.uid ? ` · ${kids.length} sponsored by you` : ""} · ${inScope.filter((m) => m.uid !== at && ["in", "late", "out"].includes(state(m))).length} checked in today`;
  const upline = mode === "mine" && at === me.uid ? [...(me.sponsorLine ?? [])].reverse().map((u) => byId(u)?.name).filter(Boolean) : [];

  const Circle = ({ m, big }: { m: Member; big?: boolean }) => (
    <span className={`org-circle ${big ? "big" : ""}`} style={{ borderColor: RING[state(m)] }}>
      <Avatar uid={m.uid} name={m.name} className="fill" />
      {!big && under(m.uid) > 0 && <span className="org-count">{under(m.uid)}</span>}
      {warn(m) && <span className="org-warn" title="No check-in for 3+ days">⚠</span>}
    </span>
  );

  return (
    <div className="org">
      <div className="org-crumbs">
        {upline.length > 0 && <span className="muted">Your line: {upline.join(" › ")} › </span>}
        {path.map((u, i) => i === path.length - 1
          ? <b key={u}>{label(u)}</b>
          : <span key={u}><button className="link" onClick={() => setFocus(u)}>{label(u)}</button> › </span>)}
      </div>
      <div className="muted small org-summary">{summary}</div>

      <div className="org-focus">
        {focusM ? <Circle m={focusM} big /> : <span className="org-circle big team">{initials(t.team?.name ?? "Team")}</span>}
        <div className="org-name">{focusM ? (focusM.uid === me.uid ? "You" : focusM.name) : t.team?.name}</div>
        <div className="muted small center">
          {focusM
            ? <>{warn(focusM) ? `No check-in for ${missedFor(focusM, statuses[focusM.uid], today)} days` : stateText(state(focusM), statuses[focusM.uid]) || "Not checked in"}
                {t.offices.find((o) => o.id === focusM.officeId) ? ` · ${t.offices.find((o) => o.id === focusM.officeId)!.name}` : ""}</>
            : t.offices.map((o) => o.name).join(" and ")}
        </div>
        {focusM && focusM.uid !== me.uid && (
          <div className="org-actions">
            <WhatsAppChip teamId={t.teamId!} m={focusM} />
            <button className="primary" onClick={() => onOpen(focusM.uid)}>View day</button>
          </div>
        )}
      </div>

      {kids.length > 0 ? (
        <>
          <div className="org-stem" />
          <div className="org-label">
            {at === TEAM ? `Top of each organization · ${kids.length}` : at === me.uid ? `Sponsored by you · ${kids.length}` : `Sponsored by ${first(focusM!.name)} · ${kids.length}`}
          </div>
          <div className="org-kids">
            {kids.map((m) => (
              <button key={m.uid} className="org-kid" onClick={() => setFocus(m.uid)}>
                <Circle m={m} />
                <span className="org-kid-name">{m.uid === me.uid ? "You" : first(m.name)}</span>
                <span className="muted org-kid-state">{warn(m) ? `No check-in ${missedFor(m, statuses[m.uid], today)} days` : STATE_SHORT[state(m)]}</span>
              </button>
            ))}
          </div>
          <p className="muted small center">Tap someone to see the people under them.</p>
        </>
      ) : (
        <p className="muted small center">
          {at === me.uid ? "No one yet. Share your sponsor code from Settings → Team → My sponsor." : at === TEAM ? "No one has a sponsor yet." : `${first(focusM!.name)} hasn't sponsored anyone yet.`}
        </p>
      )}

      {at === TEAM && loose.length > 0 && (
        <>
          <div className="org-label">No sponsor yet · {loose.length}</div>
          <div className="card-group">
            {loose.sort((a, b) => a.name.localeCompare(b.name)).map((m) => (
              <div key={m.uid} className="row org-loose">
                <Avatar uid={m.uid} name={m.name} />
                <span className="member-name"><b>{m.uid === me.uid ? "You" : m.name}</b>{t.offices.find((o) => o.id === m.officeId) ? <span className="muted"> · {t.offices.find((o) => o.id === m.officeId)!.name}</span> : null}
                  <SponsorAdmin t={t} m={m} />
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="org-legend">
        <span><i style={{ background: RING.out }} />Checked out</span><span><i style={{ background: RING.in }} />Checked in</span>
        <span><i style={{ background: RING.late }} />Late</span><span><i style={{ background: RING.none }} />Not yet</span><span>⚠ 3+ days</span>
      </div>
    </div>
  );
}

const STATE_SHORT: Record<string, string> = { none: "Not yet", in: "Checked in", late: "Late", out: "Checked out", free: "Free day", empty: "" };

/** Team → Members (leaders see who sponsors whom; the owner can change it). */
export function SponsorAdmin({ t, m }: { t: TeamState; m: Member }) {
  const owner = t.me?.role === "owner";
  const [editing, setEditing] = useState(false);
  const [pick, setPick] = useState(m.sponsorStatus === "accepted" ? m.sponsorUid ?? "" : "");
  const [busy, setBusy] = useState(false);
  const sponsor = m.sponsorUid ? t.members.find((x) => x.uid === m.sponsorUid) : null;
  // Not themselves, and not anyone below them (that would make a loop).
  const choices = t.members
    .filter((x) => x.status === "active" && x.uid !== m.uid && !(x.sponsorLine ?? []).includes(m.uid))
    .sort((a, b) => a.name.localeCompare(b.name));
  const text = sponsor
    ? m.sponsorStatus === "accepted" ? `🤝 Sponsor: ${sponsor.name}` : `🤝 Asked ${sponsor.name} to be their sponsor (waiting)`
    : "🤝 No sponsor";

  if (!editing) {
    return (
      <div className="sponsor-admin">
        <span className="muted small">{text}</span>
        {owner && <button className="link small" onClick={() => setEditing(true)}>Change</button>}
      </div>
    );
  }
  const save = async () => {
    setBusy(true);
    try { await setSponsor(t, m, pick || null); setEditing(false); } catch (e) { alert(errText(e)); }
    setBusy(false);
  };
  return (
    <div className="sponsor-admin editing">
      <label className="small">
        {first(m.name)}'s sponsor
        <select value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">No sponsor</option>
          {choices.map((x) => <option key={x.uid} value={x.uid}>{x.name}</option>)}
        </select>
      </label>
      <div className="muted small">Takes effect straight away, with no request. Everyone below {first(m.name)} moves with them.</div>
      <span className="inline">
        <button onClick={() => setEditing(false)}>Cancel</button>
        <button className="primary" disabled={busy} onClick={save}>Save</button>
      </span>
    </div>
  );
}

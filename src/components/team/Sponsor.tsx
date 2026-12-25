// Sponsors: each member can have one sponsor (the person who brought them in), added with the sponsor's code.
// Once the sponsor accepts, they and everyone above them in the line can see the member's day and goals,
// send them tasks and goals, and WhatsApp them. Only the overall team leader can change a sponsor after that.
import { ReactNode, useEffect, useState } from "react";
import { MemberStatus, checkState, downlineOf, parseDay } from "../../logic";
import {
  Member, TeamState, acceptSponsee, askSponsor, cancelSponsor, copyText, isLeader, mySponsorCode, openExternal, setSponsor,
  sponsorCodeText, useAssignments, useStatusesOf, whatsappLink,
} from "../../team";
import { WhatsAppChip, initials, rowButton, stateText } from "./Dashboard";
import { MemberDay } from "./MemberDay";
import { AssignForm, AssignedList } from "./Assign";
import { Report } from "./Report";

const errText = (e: unknown) => (e instanceof Error ? e.message.replace(/^Firebase: /, "") : String(e));
const first = (name: string) => name.trim().split(/\s+/)[0];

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
          <div className="tc-title">🤝 {m.name} added you as their sponsor</div>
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

/** Team tab → My people: everyone below you in your sponsor line. `header` sits on top (a leader's section tabs). */
export function SponsorView({ t, today, header }: { t: TeamState; today: string; header?: ReactNode }) {
  const me = t.me!;
  const people = useMyPeople(t);
  const statuses = useStatusesOf(t.teamId, people.map((p) => p.m.uid));
  const assignments = useAssignments(t.teamId, isLeader(me), me.uid);
  const [person, setPerson] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [report, setReport] = useState(false);
  const deadline = t.team?.checkInDeadline ?? "12:00";
  const list = people.map((p) => p.m);

  const personM = person ? list.find((m) => m.uid === person) : null;
  if (personM) return <MemberDay t={t} m={personM} status={statuses[personM.uid]} today={today} onBack={() => setPerson(null)} />;
  if (assigning) return <AssignForm t={t} today={today} sponsees={list} onDone={() => setAssigning(false)} />;
  if (report) return <Report t={t} today={today} statuses={statuses} sponsees={list} onBack={() => setReport(false)} />;

  const levels = [...new Set(people.map((p) => p.level))];
  const nameOf = (uid?: string | null) => t.members.find((m) => m.uid === uid)?.name ?? "";
  const mine = assignments.filter((a) => a.by === me.uid && a.recipients.some((r) => list.some((m) => m.uid === r)));

  return (
    <div className="settings team">
      {header}
      {people.length === 0 && (
        <p className="muted center">No one yet. Share your sponsor code from Settings → Team → My sponsor.</p>
      )}
      {levels.map((lv) => (
        <div key={lv}>
          <h2>{lv === 1 ? "Sponsored by you" : `Level ${lv}`} · {people.filter((p) => p.level === lv).length}</h2>
          <div className="card-group">
            {people.filter((p) => p.level === lv).map(({ m }) => {
              const s: MemberStatus | undefined = statuses[m.uid];
              const st = checkState(s, today, deadline, m.freeDay);
              const fresh = s?.day === today;
              return (
                <div key={m.uid} className="row dash-row" {...rowButton(() => setPerson(m.uid))}>
                  <span className="avatar">{initials(m.name)}</span>
                  <span className="member-name">
                    {m.name}
                    <div className={`small state-${st}`}>{stateText(st, s)}</div>
                    {lv > 1 && <div className="small muted">Sponsored by {nameOf(m.sponsorUid)}</div>}
                    <WhatsAppChip teamId={t.teamId!} m={m} />
                  </span>
                  <span className="dash-nums">
                    {fresh && s!.total > 0 ? <b>{s!.done}/{s!.total}</b> : <span className="muted">–</span>}
                    {s && s.streak > 0 && <div className="small">🏆 {s.streak}</div>}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {people.length > 0 && (
        <>
          <p className="muted small">Tap someone to see their full lists.</p>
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

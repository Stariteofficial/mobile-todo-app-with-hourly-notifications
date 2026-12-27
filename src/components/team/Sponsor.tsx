// Sponsors: each member can have one sponsor (the person who brought them in), added with the sponsor's code.
// Once the sponsor accepts, they and everyone above them in the line can see the member's day and goals,
// send them tasks and goals, and WhatsApp them. Only the overall team leader can change a sponsor after that.
import { Avatar } from "./Avatar";
import { ReactNode, useEffect, useRef, useState } from "react";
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
  const setMode = (m: "mine" | "team") => { setModeState(m); localStorage.setItem(ORG_MODE, m); };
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
      <OrgTree key={mode} t={t} today={today} mode={mode} statuses={statuses} onOpen={setPerson} />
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
// Tree layout, in pixels at 100% zoom.
const COL = 64, ROW = 100, PAD = 8;

type Node = { id: string; m: Member | null; kids: Node[]; hidden: number; depth: number; x: number };

function OrgTree({ t, today, mode, statuses, onOpen }: {
  t: TeamState; today: string; mode: "mine" | "team"; statuses: Record<string, MemberStatus>; onOpen: (uid: string) => void;
}) {
  const me = t.me!;
  const deadline = t.team?.checkInDeadline ?? "12:00";
  const active = t.members.filter((m) => m.status === "active");
  const byId = (u: string) => active.find((m) => m.uid === u);
  const linked = (m: Member) => m.sponsorStatus === "accepted" && !!m.sponsorUid && !!byId(m.sponsorUid);
  const kidsOf = (u: string) => active.filter((m) => linked(m) && m.sponsorUid === u).sort((a, b) => a.name.localeCompare(b.name));
  const under = (u: string) => downlineOf(u, active).length;
  const state = (m: Member) => checkState(statuses[m.uid], today, deadline, m.freeDay);
  const warn = (m: Member) => state(m) === "none" && missedFor(m, statuses[m.uid], today) >= 3;
  const office = (m: Member) => t.offices.find((o) => o.id === m.officeId)?.name;

  const [open, setOpen] = useState<Set<string>>(new Set()); // folded branches the person opened
  const [picked, setPicked] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number | null>(null); // null = fit to the screen
  const box = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(340);

  const tops = active.filter((m) => !linked(m) && under(m.uid) > 0).sort((a, b) => under(b.uid) - under(a.uid));
  const loose = active.filter((m) => !linked(m) && under(m.uid) === 0 && m.role !== "owner");
  const limit = mode === "team" ? 2 : 3; // levels shown below the top before branches fold

  // Build the visible tree, then place it: leaves side by side, each parent centred over its children.
  let leaf = 0;
  const seen = new Set<string>();
  const build = (id: string, m: Member | null, depth: number): Node => {
    seen.add(id);
    let kids = id === TEAM ? tops : kidsOf(id).filter((k) => !seen.has(k.uid));
    let hidden = 0;
    if (depth >= limit && kids.length && !open.has(id)) { hidden = under(id); kids = []; }
    const n: Node = { id, m, kids: kids.map((k) => build(k.uid, k, depth + 1)), hidden, depth, x: 0 };
    n.x = n.kids.length ? (n.kids[0].x + n.kids[n.kids.length - 1].x) / 2 : leaf++;
    return n;
  };
  const root = mode === "team" ? build(TEAM, null, 0) : build(me.uid, me, 0);
  const all: Node[] = [];
  const walk = (n: Node) => { all.push(n); n.kids.forEach(walk); };
  walk(root);
  const depthMax = Math.max(...all.map((n) => n.depth));
  const w = Math.max(1, leaf) * COL + PAD * 2, h = (depthMax + 1) * ROW + 10;
  const px = (n: Node) => PAD + n.x * COL + COL / 2;
  const py = (n: Node) => n.depth * ROW;
  const size = (n: Node) => (n.depth === 0 ? 66 : 50);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setBoxW(el.clientWidth);
    measure();
    window.addEventListener("resize", measure);
    // Pinch to zoom on touch screens.
    let d0 = 0, z0 = 1;
    const dist = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const start = (e: TouchEvent) => { if (e.touches.length === 2) { d0 = dist(e); z0 = Number(el.dataset.zoom) || 1; } };
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !d0) return;
      e.preventDefault();
      setZoom(Math.min(1.6, Math.max(0.45, z0 * (dist(e) / d0))));
    };
    const end = () => { d0 = 0; };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    return () => { window.removeEventListener("resize", measure); el.removeEventListener("touchstart", start); el.removeEventListener("touchmove", move); el.removeEventListener("touchend", end); };
  }, []);
  const fit = Math.max(0.72, Math.min(1.15, boxW / w));
  const z = zoom ?? fit;

  // The numbers at the top.
  const inMine = [me, ...downlineOf(me.uid, active).map((d) => byId(d.uid)!).filter(Boolean)];
  const below = inMine.slice(1);
  const done = below.filter((m) => ["in", "late", "out"].includes(state(m))).length;
  const stats: [string, string][] = mode === "team"
    ? [[String(active.length), active.length === 1 ? "member" : "members"], [String(tops.length), tops.length === 1 ? "organization" : "organizations"], [String(loose.length), "no sponsor yet"]]
    : [[String(below.length), "in your organization"], [String(kidsOf(me.uid).length), "sponsored by you"], [`${done}/${below.length}`, "checked in today"]];
  const upline = mode === "mine" ? [...(me.sponsorLine ?? [])].reverse().map((u) => byId(u)?.name).filter(Boolean) as string[] : [];
  const pickedM = picked ? byId(picked) : null;

  return (
    <div className="org">
      {upline.length > 0 && (
        <div className="org-line">Your line: {upline.map((n, i) => <span key={i}><b>{n}</b> → </span>)}<b>You</b></div>
      )}
      <div className="org-stats">
        {stats.map(([n, l]) => <div key={l}><b>{n}</b><span>{l}</span></div>)}
      </div>

      {all.length === 1 ? (
        <p className="muted small center org-empty">
          {mode === "team" ? "No one has a sponsor yet." : "No one yet. Share your sponsor code from Settings → Team → My sponsor."}
        </p>
      ) : (
        <>
          <div className="org-canvas" ref={box} data-zoom={z}>
            <div style={{ width: w * z, height: h * z, margin: w * z < boxW ? "0 auto" : undefined }}>
              <div className="org-plane" style={{ width: w, height: h, transform: `scale(${z})` }}>
                <svg width={w} height={h} className="org-lines">
                  {all.flatMap((n) => n.kids.map((k) => {
                    const x1 = px(n), y1 = py(n) + size(n) + 26, x2 = px(k), y2 = py(k) - 4, my = (y1 + y2) / 2;
                    return <path key={n.id + k.id} d={`M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`} />;
                  }))}
                </svg>
                {all.map((n) => {
                  const m = n.m;
                  const left = px(n) - COL / 2, top = py(n);
                  if (!m) return (
                    <div key={n.id} className="org-node" style={{ left, top, width: COL }}>
                      <span className="org-circle team" style={{ width: size(n), height: size(n) }}>{initials(t.team?.name ?? "Team")}</span>
                      <span className="org-node-name wide">{t.team?.name ?? "Team"}</span>
                    </div>
                  );
                  const st = state(m);
                  return (
                    <div key={n.id} className="org-node" style={{ left, top, width: COL }}>
                      <button className={`org-circle ${n.depth === 0 && mode === "mine" ? "me" : ""}`} style={{ width: size(n), height: size(n), borderColor: RING[st] }}
                        onClick={() => setPicked(m.uid)} aria-label={m.name}>
                        <Avatar uid={m.uid} name={m.name} className="fill" />
                        <span className="org-dot" style={{ background: RING[st] }} />
                        {warn(m) && <span className="org-warn" title="No check-in for 3+ days">⚠</span>}
                        {n.kids.length > 0 && n.depth > 0 && <span className="org-count">{under(m.uid)}</span>}
                      </button>
                      {n.hidden > 0 && (
                        <button className="org-more" style={{ top: size(n) - 14 }} onClick={() => setOpen(new Set(open).add(n.id))} aria-label={`Show ${n.hidden} more`}>+{n.hidden}</button>
                      )}
                      <span className={`org-node-name ${n.depth === 0 ? "wide" : ""}`}>{m.uid === me.uid ? "You" : first(m.name)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="org-tools">
            <span className="muted small">{all.some((n) => n.hidden) ? "Tap +N to open a branch · " : ""}{w * z > boxW ? "swipe to see more · " : ""}pinch to zoom</span>
            <span className="org-zoom">
              <button onClick={() => setZoom(Math.max(0.45, z - 0.15))} aria-label="Zoom out">−</button>
              <button onClick={() => setZoom(Math.min(1.6, z + 0.15))} aria-label="Zoom in">+</button>
            </span>
          </div>
        </>
      )}

      <div className="org-legend">
        <span><i style={{ background: RING.out }} />Checked out</span><span><i style={{ background: RING.in }} />Checked in</span>
        <span><i style={{ background: RING.late }} />Late</span><span><i style={{ background: RING.none }} />Not yet</span><span>⚠ 3+ days</span>
      </div>

      {mode === "team" && loose.length > 0 && (
        <>
          <div className="org-label">No sponsor yet · {loose.length}</div>
          <div className="card-group">
            {loose.sort((a, b) => a.name.localeCompare(b.name)).map((m) => (
              <div key={m.uid} className="row org-loose">
                <Avatar uid={m.uid} name={m.name} />
                <span className="member-name"><b>{m.name}</b>{office(m) ? <span className="muted"> · {office(m)}</span> : null}
                  <SponsorAdmin t={t} m={m} />
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      {pickedM && (
        <div className="sheet-back" onClick={() => setPicked(null)}>
          <div className="sheet org-sheet" onClick={(e) => e.stopPropagation()}>
            <span className="org-circle big" style={{ borderColor: RING[state(pickedM)] }}><Avatar uid={pickedM.uid} name={pickedM.name} className="fill" /></span>
            <div className="org-name">{pickedM.uid === me.uid ? "You" : pickedM.name}</div>
            <div className="muted small center">
              {warn(pickedM) ? `No check-in for ${missedFor(pickedM, statuses[pickedM.uid], today)} days` : stateText(state(pickedM), statuses[pickedM.uid]) || "Not checked in"}
              {office(pickedM) ? ` · ${office(pickedM)}` : ""}
              {under(pickedM.uid) ? ` · ${under(pickedM.uid)} in their organization` : ""}
            </div>
            <div className="org-actions">
              {pickedM.uid !== me.uid && <WhatsAppChip teamId={t.teamId!} m={pickedM} />}
              {pickedM.uid !== me.uid && <button className="primary" onClick={() => { setPicked(null); onOpen(pickedM.uid); }}>View day</button>}
              <button onClick={() => setPicked(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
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

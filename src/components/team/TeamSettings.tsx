import { useEffect, useRef, useState } from "react";
import { JOIN_EVENT, PENDING_JOIN } from "../../widget";
import {
  Invite, TeamState, badgeFor, clearTeam, createTeam, joinTeam, leadersOf, leaveTeam, lookupInvite, normalizeCode,
  saveWhatsapp, updateProfile,
} from "../../team";
import { ProfileDraft, ProfileFields, draftBirthday, draftFrom } from "./ProfileFields";
import { SponsorCard } from "./Sponsor";

const errText = (e: unknown) => (e instanceof Error ? e.message.replace(/^Firebase: /, "") : String(e));

/** Settings → Team: create or join a team, wait for approval, edit your team details, or leave. */
export function TeamSettings({ uid, t }: { uid: string; t: TeamState }) {
  const [mode, setMode] = useState<"none" | "join" | "create" | "edit">("none");
  // A code from an invite link (lumitrack://join?code=…).
  const [linkCode, setLinkCode] = useState(() => localStorage.getItem(PENDING_JOIN) ?? "");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onJoin = () => setLinkCode(localStorage.getItem(PENDING_JOIN) ?? "");
    window.addEventListener(JOIN_EVENT, onJoin);
    return () => window.removeEventListener(JOIN_EVENT, onJoin);
  }, []);
  useEffect(() => {
    if (!linkCode || !t.loaded) return;
    if (t.teamId && t.me) {
      localStorage.removeItem(PENDING_JOIN); // already in a team
      setLinkCode("");
      return;
    }
    if (!t.teamId) setMode("join");
    setTimeout(() => box.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 200);
  }, [linkCode, t.loaded, t.teamId, t.me]);

  if (!t.loaded) return null;

  // Removed from the team, or the request was declined.
  if (t.teamId && !t.me) {
    return (
      <>
        <h2>Team</h2>
        <div className="card-group"><div className="row">
          <span>You're no longer a member of {t.team?.name ?? "this team"}. Your own tasks and history are unchanged.</span>
          <button onClick={() => clearTeam(uid, t.teamId)}>OK</button>
        </div></div>
      </>
    );
  }

  if (!t.teamId) {
    return (
      <>
        <h2 ref={box}>Team</h2>
        {mode === "join" ? (
          <JoinFlow uid={uid} initialCode={linkCode} key={linkCode}
            onCancel={() => { setMode("none"); localStorage.removeItem(PENDING_JOIN); setLinkCode(""); }} />
        )
          : mode === "create" ? <CreateFlow uid={uid} onCancel={() => setMode("none")} />
          : (
            <div className="card-group">
              <div className="row">
                <span>Join your team with the invite code your team leader sent you.</span>
                <button className="primary" onClick={() => setMode("join")}>Join a team</button>
              </div>
              <div className="row">
                <span className="muted small">Starting a new team as its overall leader?</span>
                <button onClick={() => setMode("create")}>Create a team</button>
              </div>
            </div>
          )}
      </>
    );
  }

  const me = t.me!;
  const office = t.offices.find((o) => o.id === me.officeId);

  if (me.status === "pending") {
    return (
      <>
        <h2>Team</h2>
        <div className="card-group">
          <div className="row"><span>
            <b>Waiting for approval</b>
            <div className="muted small">
              You asked to join {t.team?.name ?? "the team"}{office ? ` · ${office.name}` : ""}. {office?.leaderTitle ?? "Your team leader"} or {t.team?.ownerName ?? "the overall team leader"} will approve you soon.
              Until then, LumiTrack works as before.
            </div>
          </span></div>
          <div className="row">
            <span className="muted small">Joined by mistake?</span>
            <button onClick={() => leaveTeam(uid, t.teamId!)}>Cancel request</button>
          </div>
        </div>
      </>
    );
  }

  const badge = badgeFor(me, t.team, t.offices);
  const viewers = [...leadersOf(me, t.members),
    ...t.members.filter((m) => (me.sponsorLine ?? []).includes(m.uid) && !leadersOf(me, t.members).some((l) => l.uid === m.uid))];
  return (
    <>
      <h2>Team</h2>
      <div className="card-group">
        <div className="row"><span>
          <b>{t.team?.name}</b>{office ? ` · ${office.name}` : ""}
          <div className="muted small">You appear as <b>{me.name}</b>{badge ? <> <span className="badge">{badge}</span></> : null}</div>
        </span></div>
        {me.role !== "owner" && (
          <div className="row"><span className="muted small">
            👁 {viewers.length
              ? <>{viewers.map((v) => v.name).join(" and ")} can see your tasks, weekly goals and history.</>
              : <>Your team leaders can see your tasks, weekly goals and history.</>}
          </span></div>
        )}
        {mode === "edit" ? (
          <EditProfile uid={uid} t={t} onDone={() => setMode("none")} />
        ) : (
          <div className="row">
            <span>My team details</span>
            <span className="inline">
              <button onClick={() => setMode("edit")}>Edit</button>
              {me.role !== "owner" && (
                <button className="danger" onClick={() => {
                  if (confirm(`Leave ${t.team?.name}? Your leaders will no longer see your lists. Your own tasks and history stay with you.`)) leaveTeam(uid, t.teamId!, me.sponsorCode);
                }}>Leave team</button>
              )}
            </span>
          </div>
        )}
      </div>
      <SponsorCard t={t} />
    </>
  );
}

function EditProfile({ uid, t, onDone }: { uid: string; t: TeamState; onDone: () => void }) {
  const me = t.me!;
  const [d, setD] = useState<ProfileDraft>(draftFrom({ ...me, whatsapp: t.whatsapp }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const save = async () => {
    if (!d.name.trim()) return setErr("Please enter your name.");
    setBusy(true);
    try {
      await updateProfile(t.teamId!, uid, { name: d.name, freeDay: d.freeDay, birthday: draftBirthday(d) });
      if (d.whatsapp.trim() !== t.whatsapp) await saveWhatsapp(t.teamId!, uid, d.whatsapp);
      onDone();
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
    }
  };
  return (
    <div className="pad">
      <ProfileFields value={d} onChange={setD} />
      {err && <p className="error">{err}</p>}
      <div className="actions">
        <button onClick={onDone}>Cancel</button>
        <button className="primary" disabled={busy} onClick={save}>Save</button>
      </div>
    </div>
  );
}

function JoinFlow({ uid, initialCode, onCancel }: { uid: string; initialCode: string; onCancel: () => void }) {
  const [code, setCode] = useState(normalizeCode(initialCode));
  const [invite, setInvite] = useState<Invite | null>(null);
  const [step, setStep] = useState<"code" | "notice" | "profile">("code");
  const [d, setD] = useState<ProfileDraft>({ name: "", freeDay: "sun", whatsapp: "", bMonth: 0, bDay: 0, showBirthday: false });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const check = async () => {
    setErr("");
    setBusy(true);
    try {
      const r = await lookupInvite(code);
      if (r.ok) {
        setInvite(r.invite);
        setStep("notice");
      } else {
        setErr(r.reason === "used" ? "This leader invite has already been used. Ask for a new one."
          : r.reason === "expired" ? "This invite has expired. Ask for a new one."
          : r.reason === "sponsor" ? "That's a sponsor code. To join, use the invite code from your team leader. Add your sponsor after you've joined."
          : "That code wasn't found. Check it and try again.");
      }
    } catch (e) {
      setErr(errText(e));
    }
    setBusy(false);
  };

  const join = async () => {
    if (!d.name.trim()) return setErr("Please enter your name.");
    setErr("");
    setBusy(true);
    try {
      await joinTeam(uid, invite!, { name: d.name, freeDay: d.freeDay, birthday: draftBirthday(d), whatsapp: d.whatsapp });
      localStorage.removeItem(PENDING_JOIN);
    } catch (e) {
      setErr(invite!.kind === "leader" ? "This leader invite can't be used. It may have been used or expired; ask for a new one." : errText(e));
      setBusy(false);
    }
  };

  const leader = invite?.kind === "leader";
  return (
    <div className="card-group pad">
      {step === "code" && (
        <>
          <label className="form">
            <span>Invite code</span>
            <input value={code} autoFocus autoCapitalize="characters" placeholder="e.g. K7P4-M3QX"
              onChange={(e) => setCode(e.target.value)} onBlur={() => setCode(normalizeCode(code))}
              onKeyDown={(e) => { if (e.key === "Enter") check(); }} />
          </label>
          {err && <p className="error">{err}</p>}
          <div className="actions">
            <button onClick={onCancel}>Cancel</button>
            <button className="primary" disabled={busy || normalizeCode(code).length < 9} onClick={check}>Continue</button>
          </div>
        </>
      )}

      {step === "notice" && invite && (
        <>
          <h3 className="join-title">{leader ? `Become ${invite.leaderTitle}` : `Join ${invite.teamName}`}</h3>
          <p className="muted">{invite.teamName} · {invite.officeName}</p>
          <div className="notice">
            <b>👁 Who can see your list</b>
            <p>
              {invite.ownerName} (👑 {invite.ownerTitle}){leader ? "" : <> and the ⭐ {invite.leaderTitle}</>} will be able to see your
              tasks, weekly goals and history, so please don't put anything private in LumiTrack.
            </p>
            <p>Your own tasks stay yours. If you leave the team, they stay with you.</p>
          </div>
          {leader && <p className="muted small">This invite makes you {invite.leaderTitle}. You'll see and approve the members of {invite.officeName}.</p>}
          <div className="actions">
            <button onClick={onCancel}>Not now</button>
            <button className="primary" onClick={() => setStep("profile")}>Continue</button>
          </div>
        </>
      )}

      {step === "profile" && invite && (
        <>
          <ProfileFields value={d} onChange={setD} />
          {err && <p className="error">{err}</p>}
          {!leader && <p className="muted small">{invite.leaderTitle} or {invite.ownerName} will approve your request.</p>}
          <div className="actions">
            <button onClick={() => setStep("notice")}>Back</button>
            <button className="primary" disabled={busy} onClick={join}>{leader ? "Join as leader" : "Join team"}</button>
          </div>
        </>
      )}
    </div>
  );
}

function CreateFlow({ uid, onCancel }: { uid: string; onCancel: () => void }) {
  const [teamName, setTeamName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [offices, setOffices] = useState(["Office 1", "Office 2"]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const create = async () => {
    if (!teamName.trim() || !ownerName.trim()) return setErr("Please fill in the team name and your name.");
    if (!offices.some((o) => o.trim())) return setErr("Add at least one office.");
    setBusy(true);
    try {
      await createTeam(uid, { teamName, ownerName, offices });
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
    }
  };
  return (
    <div className="card-group pad">
      <div className="form">
        <label><span>Team name</span><input value={teamName} placeholder="e.g. Luminary Team" onChange={(e) => setTeamName(e.target.value)} /></label>
        <label><span>Your name, as the team sees it</span><input value={ownerName} placeholder="e.g. Mr. Joseph Alalade" onChange={(e) => setOwnerName(e.target.value)} /></label>
        <div>
          <span className="label">Offices</span>
          {offices.map((o, i) => (
            <div key={i} className="inline office-row">
              <input value={o} onChange={(e) => setOffices(offices.map((x, j) => (j === i ? e.target.value : x)))} />
              {offices.length > 1 && <button onClick={() => setOffices(offices.filter((_, j) => j !== i))} aria-label="Remove office">✕</button>}
            </div>
          ))}
          <button className="link" onClick={() => setOffices([...offices, `Office ${offices.length + 1}`])}>+ Add office</button>
        </div>
        <p className="muted small">You'll be the 👑 Overall Team Leader. Your tasks and history stay as they are. Next, you can invite each office's team leader and members from the Team tab.</p>
      </div>
      {err && <p className="error">{err}</p>}
      <div className="actions">
        <button onClick={onCancel}>Cancel</button>
        <button className="primary" disabled={busy} onClick={create}>Create team</button>
      </div>
    </div>
  );
}

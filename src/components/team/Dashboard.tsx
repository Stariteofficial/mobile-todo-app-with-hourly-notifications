import { CheckState, MemberStatus, checkState, clockLabel, dayKey, deadlineLabel, missedRun } from "../../logic";
import { Member, Office, TeamState, badgeFor, openExternal, useContact, whatsappLink } from "../../team";

export const STATE_LABEL: Record<CheckState, string> = {
  none: "⏳ Not checked in", in: "✅ Checked in", late: "🟠 Late check-in", out: "🏁 Checked out", free: "🌴 Free day", empty: "",
};

export function stateText(st: CheckState, s: MemberStatus | undefined) {
  const at = st === "out" ? s?.checkOutAt : st === "in" || st === "late" ? s?.checkInAt : null;
  return at ? `${STATE_LABEL[st]}, ${clockLabel(at)}` : STATE_LABEL[st];
}

/** Lets a whole row act as a button while holding a real button (e.g. WhatsApp) inside it. */
export const rowButton = (onClick: () => void) => ({
  role: "button", tabIndex: 0, onClick,
  onKeyDown: (e: { key: string; target: EventTarget; currentTarget: EventTarget; preventDefault(): void }) => {
    if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); onClick(); }
  },
});

/** A small WhatsApp button for leaders, shown only when the member has saved a number. */
export function WhatsAppChip({ teamId, m }: { teamId: string; m: Member }) {
  const phone = useContact(teamId, m.uid);
  if (!phone) return null;
  return (
    <button type="button" className="wa-chip" aria-label={`WhatsApp ${m.name}`}
      onClick={(e) => { e.stopPropagation(); openExternal(whatsappLink(`Hi ${m.name.trim().split(/\s+/)[0]}, `, phone)); }}>
      💬 WhatsApp
    </button>
  );
}

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export function missedFor(m: Member, s: MemberStatus | undefined, today: string) {
  return missedRun(s?.lastCheckInDay ?? null, dayKey(new Date(m.joinedAt)), today, m.freeDay);
}

export function followUpText(m: Member, days: number) {
  const first = m.name.trim().split(/\s+/)[0];
  return `Hi ${first}, hope you're doing well 😊\n\nI noticed you haven't checked in on LumiTrack for the last ${days} days. Is everything okay?\n\n` +
    `If something's getting in the way, just let me know and we'll sort it out. Otherwise, post today's list when you get a chance. You've got this 💪`;
}

/** The Team tab's "Today": every member's check-in status, progress and streak. */
export function Dashboard({ t, office, members, statuses, today, onOpen }: {
  t: TeamState; office: Office; members: Member[]; statuses: Record<string, MemberStatus>; today: string; onOpen: (uid: string) => void;
}) {
  const deadline = t.team?.checkInDeadline ?? "12:00";
  const rows = members.map((m) => {
    const s = statuses[m.uid];
    return { m, s, st: checkState(s, today, deadline, m.freeDay), missed: missedFor(m, s, today) };
  });
  const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  const expected = count((r) => r.st !== "free");
  const checkedIn = count((r) => r.st === "in" || r.st === "late" || r.st === "out");
  const out = count((r) => r.st === "out");
  const alerts = rows.filter((r) => r.missed >= 3 && (r.st === "none" || r.st === "free"));
  const order: CheckState[] = ["none", "late", "in", "out", "free", "empty"];
  const sorted = [...rows].sort((a, b) => order.indexOf(a.st) - order.indexOf(b.st) || a.m.name.localeCompare(b.m.name));

  return (
    <>
      <div className="stat-cards dash">
        <div className="stat"><div className="num">{checkedIn}<small>/{expected}</small></div><div className="label">checked in</div></div>
        <div className="stat"><div className="num">{out}</div><div className="label">checked out</div></div>
        <div className="stat"><div className="num">{Math.max(0, expected - checkedIn)}</div><div className="label">not yet</div></div>
      </div>
      <p className="muted small center">Check-in deadline: {deadlineLabel(deadline)} · {office.name}</p>

      {alerts.map((r) => <FollowUp key={r.m.uid} teamId={t.teamId!} m={r.m} days={r.missed} />)}

      <div className="card-group">
        {sorted.length === 0 && <div className="row"><span className="muted">No members in {office.name} yet.</span></div>}
        {sorted.map(({ m, s, st }) => {
          const fresh = s?.day === today;
          const badge = badgeFor(m, t.team, t.offices);
          return (
            <div key={m.uid} className="row dash-row" {...rowButton(() => onOpen(m.uid))}>
              <span className="avatar">{initials(m.name)}</span>
              <span className="member-name">
                {m.name} {badge && <span className="badge">{badge}</span>}
                <div className={`small state-${st}`}>{stateText(st, s)}</div>
                {s && (s.workDaysWeek || s.goalsTotal) ? (
                  <div className="small muted">
                    {s.workDaysWeek ? `On time ${s.onTimeWeek ?? 0}/${s.workDaysWeek} this week` : ""}
                    {s.workDaysWeek && s.goalsTotal ? " · " : ""}
                    {s.goalsTotal ? `🎯 ${s.goalsDone}/${s.goalsTotal} goals` : ""}
                  </div>
                ) : null}
                {m.uid !== t.me?.uid && <WhatsAppChip teamId={t.teamId!} m={m} />}
              </span>
              <span className="dash-nums">
                {fresh && s!.total > 0 ? <b>{s!.done}/{s!.total}</b> : <span className="muted">–</span>}
                {s && s.streak > 0 && <div className="small">🏆 {s.streak}</div>}
              </span>
            </div>
          );
        })}
      </div>
      <p className="muted small">Tap someone to see their full lists. Statuses update when members open LumiTrack.</p>
    </>
  );
}

function FollowUp({ teamId, m, days }: { teamId: string; m: Member; days: number }) {
  const phone = useContact(teamId, m.uid);
  return (
    <div className="alert">
      <span>⚠️ <b>{m.name}</b>: no check-in for {days} days</span>
      {phone === null ? null : phone
        ? <button className="primary" onClick={() => openExternal(whatsappLink(followUpText(m, days), phone))}>💬 WhatsApp</button>
        : <span className="muted small">No WhatsApp number added</span>}
    </div>
  );
}

import { Avatar } from "./Avatar";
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

export { initials } from "./Avatar";

export function missedFor(m: Member, s: MemberStatus | undefined, today: string) {
  return missedRun(s?.lastCheckInDay ?? null, dayKey(new Date(m.joinedAt)), today, m.freeDay);
}

export function followUpText(m: Member, days: number) {
  const first = m.name.trim().split(/\s+/)[0];
  return `Hi ${first}, hope you're doing well 😊\n\nI noticed you haven't checked in on LumiTrack for the last ${days} days. Is everything okay?\n\n` +
    `If something's getting in the way, just let me know and we'll sort it out. Otherwise, post today's list when you get a chance. You've got this 💪`;
}

export function FollowUp({ teamId, m, days }: { teamId: string; m: Member; days: number }) {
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

import { FREE_DAYS, FreeDay, monthNames } from "../../team";

export interface ProfileDraft {
  name: string;
  freeDay: FreeDay;
  whatsapp: string;
  /** Birthday month (1-12) and day, or 0 when not set. */
  bMonth: number;
  bDay: number;
  showBirthday: boolean;
}

export const draftBirthday = (d: ProfileDraft): string | null =>
  d.showBirthday && d.bMonth && d.bDay ? `${String(d.bMonth).padStart(2, "0")}-${String(d.bDay).padStart(2, "0")}` : null;

export function draftFrom(p: { name: string; freeDay: FreeDay; birthday: string | null; whatsapp: string }): ProfileDraft {
  const [m, d] = p.birthday ? p.birthday.split("-").map(Number) : [0, 0];
  return { name: p.name, freeDay: p.freeDay, whatsapp: p.whatsapp, bMonth: m, bDay: d, showBirthday: !!p.birthday };
}

/** Name, free day, WhatsApp number and birthday: the details a team member fills in. */
export function ProfileFields({ value, onChange }: { value: ProfileDraft; onChange: (d: ProfileDraft) => void }) {
  const set = (p: Partial<ProfileDraft>) => onChange({ ...value, ...p });
  const days = new Date(2024, value.bMonth || 1, 0).getDate();
  return (
    <div className="form">
      <label>
        <span>Your name</span>
        <input value={value.name} maxLength={60} placeholder="As your team knows you" onChange={(e) => set({ name: e.target.value })} />
      </label>
      <div>
        <span className="label">Free day</span>
        <div className="seg small">
          {FREE_DAYS.map((f) => (
            <button type="button" key={f.id} className={value.freeDay === f.id ? "on" : ""} onClick={() => set({ freeDay: f.id })}>{f.label}</button>
          ))}
        </div>
        <div className="muted small">No check-in is expected on your free day, and it doesn't break your streak.</div>
      </div>
      <label>
        <span>WhatsApp number</span>
        <input type="tel" inputMode="tel" value={value.whatsapp} placeholder="+234 801 234 5678" onChange={(e) => set({ whatsapp: e.target.value })} />
        <div className="muted small">Optional. Only your team leaders can see it.</div>
      </label>
      <div>
        <label className="check-row">
          <input type="checkbox" className="switch" checked={value.showBirthday} onChange={(e) => set({ showBirthday: e.target.checked })} />
          <span>Show my birthday to the team</span>
        </label>
        {value.showBirthday && (
          <div className="inline birthday">
            <select value={value.bDay} onChange={(e) => set({ bDay: +e.target.value })}>
              <option value={0}>Day</option>
              {Array.from({ length: days }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
            <select value={value.bMonth} onChange={(e) => set({ bMonth: +e.target.value, bDay: Math.min(value.bDay, new Date(2024, +e.target.value, 0).getDate()) })}>
              <option value={0}>Month</option>
              {monthNames.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </div>
        )}
        <div className="muted small">Day and month only, never the year.</div>
      </div>
    </div>
  );
}

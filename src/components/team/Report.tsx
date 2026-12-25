import { useEffect, useState } from "react";
import { MemberStatus, WeekNumbers, addDays, dayKey, parseDay, pct, toCsv, weekNumbers, weekOf } from "../../logic";
import { loadMemberWeek } from "../../store";
import { Member, TeamState, officesLedBy } from "../../team";
import { saveFile } from "../../files";

type Row = { m: Member; n: WeekNumbers };
const fmt = (d: string) => parseDay(d).toLocaleDateString(undefined, { day: "numeric", month: "short" });
const ZERO: WeekNumbers = { workDays: 0, checkIns: 0, onTime: 0, late: 0, checkOuts: 0, missed: 0, tasksDone: 0, tasksTotal: 0, goalsDone: 0, goalsTotal: 0 };
const sum = (rows: Row[]): WeekNumbers => rows.reduce((a, { n }) => {
  const out = { ...a };
  (Object.keys(n) as (keyof WeekNumbers)[]).forEach((k) => (out[k] += n[k]));
  return out;
}, { ...ZERO });

/** Team tab → Weekly report: each member's week, for one office or all of them, downloadable as a spreadsheet. */
/** `sponsees`: a sponsor's report on the people below them, in place of an office. */
export function Report({ t, today, statuses, onBack, sponsees }: { t: TeamState; today: string; statuses: Record<string, MemberStatus>; onBack: () => void; sponsees?: Member[] }) {
  const me = t.me!;
  const owner = me.role === "owner";
  const mine = officesLedBy(me, t.offices);
  const thisWeek = weekOf(today);
  const [week, setWeek] = useState(addDays(thisWeek, -7));
  const [officeId, setOfficeId] = useState<string>(owner ? "all" : mine[0]?.id ?? "");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const deadline = t.team?.checkInDeadline ?? "12:00";
  const offices = officeId === "all" ? mine : mine.filter((o) => o.id === officeId);
  const people = (sponsees ?? t.members.filter((m) => m.status === "active" && m.role !== "owner" && offices.some((o) => o.id === m.officeId)))
    .sort((a, b) => (t.offices.findIndex((o) => o.id === a.officeId) - t.offices.findIndex((o) => o.id === b.officeId)) || a.name.localeCompare(b.name));
  const peopleKey = people.map((m) => m.uid + m.freeDay + m.joinedAt).join(",");

  useEffect(() => {
    let live = true;
    setRows(null); setErr("");
    Promise.all(people.map(async (m) => {
      const { stats, goals } = await loadMemberWeek(m.uid, week);
      return { m, n: weekNumbers({ stats, goals, week, today, freeDay: m.freeDay, joinedDay: dayKey(new Date(m.joinedAt)), deadline }) };
    })).then((r) => live && setRows(r), (e) => live && setErr(`Couldn't load the report: ${e instanceof Error ? e.message : e}`));
    return () => { live = false; };
  }, [week, peopleKey, deadline, today]); // eslint-disable-line react-hooks/exhaustive-deps

  const officeName = (id: string | null) => t.offices.find((o) => o.id === id)?.name ?? "";
  const title = `${t.team?.name ?? "Team"} weekly report, ${fmt(week)} – ${fmt(addDays(week, 6))}`;

  const download = () => {
    if (!rows) return;
    const head = ["Office", "Name", "Role", "Working days", "Checked in", "On time", "Late", "Checked out", "Not checked out",
      "Check-in rate", "Check-out rate", "Tasks done", "Tasks planned", "Weekly goals done", "Weekly goals", "Streak now"];
    const line = (office: string, name: string, role: string, n: WeekNumbers, streak: number | string) => [
      office, name, role, n.workDays, n.checkIns, n.onTime, n.late, n.checkOuts, n.missed,
      pct(n.checkIns, n.workDays), pct(n.checkOuts, n.workDays), n.tasksDone, n.tasksTotal, n.goalsDone, n.goalsTotal, streak];
    const out: (string | number)[][] = [[title], [`Check-in deadline ${deadline}. Free days and days before joining aren't counted.`], [], head];
    if (sponsees) {
      rows.forEach(({ m, n }) => out.push(line(officeName(m.officeId), m.name, "Sponsored", n, statuses[m.uid]?.streak ?? "")));
      out.push(line("", "My people total", "", sum(rows), ""));
    }
    for (const o of sponsees ? [] : offices) {
      const inO = rows.filter((r) => r.m.officeId === o.id);
      inO.forEach(({ m, n }) => out.push(line(o.name, m.name, m.role === "leader" ? o.leaderTitle : "Member", n, statuses[m.uid]?.streak ?? "")));
      out.push(line(o.name, "Office total", "", sum(inO), ""));
      out.push([]);
    }
    if (!sponsees && offices.length > 1) out.push(line("All offices", "Team total", "", sum(rows), ""));
    saveFile(`LumiTrack report ${week}${sponsees ? " my people" : officeId === "all" ? "" : ` ${officeName(officeId)}`}.csv`, toCsv(out)).catch((e) => setErr(`Couldn't save: ${e instanceof Error ? e.message : e}`));
  };

  const total = rows ? sum(rows) : ZERO;
  return (
    <div className="report">
      <button className="link back" onClick={onBack}>‹ Team</button>
      <h2 className="assign-title">📊 Weekly report</h2>
      <div className="week-nav">
        <button aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))}>‹</button>
        <b>{week === thisWeek ? "This week" : week === addDays(thisWeek, -7) ? "Last week" : ""} {fmt(week)} – {fmt(addDays(week, 6))}</b>
        <button aria-label="Next week" disabled={week >= thisWeek} onClick={() => setWeek(addDays(week, 7))}>›</button>
      </div>
      {sponsees && <p className="muted small center">The people you sponsor, and theirs.</p>}
      {!sponsees && mine.length > 1 && (
        <div className="seg">
          {owner && <button className={officeId === "all" ? "on" : ""} onClick={() => setOfficeId("all")}>All</button>}
          {mine.map((o) => <button key={o.id} className={officeId === o.id ? "on" : ""} onClick={() => setOfficeId(o.id)}>{o.name}</button>)}
        </div>
      )}
      {err && <div className="error">{err}</div>}
      {!rows && !err && <div className="empty"><div className="spinner" /></div>}
      {rows && (
        <>
          <div className="stat-cards">
            <div className="stat"><div className="num">{pct(total.checkIns, total.workDays)}</div><div className="label">checked in</div></div>
            <div className="stat"><div className="num">{pct(total.onTime, total.checkIns)}</div><div className="label">of those on time</div></div>
            <div className="stat"><div className="num">{pct(total.checkOuts, total.workDays)}</div><div className="label">checked out</div></div>
          </div>
          <div className="card-group report-table">
            <div className="row report-row head small"><span>Name</span><span>In</span><span>On time</span><span>Out</span><span>🎯</span></div>
            {rows.length === 0 && <div className="row"><span className="muted small">No members yet.</span></div>}
            {rows.map(({ m, n }) => (
              <div key={m.uid} className="row report-row small">
                <span className="rr-name">{m.name}{officeId === "all" || sponsees ? <span className="muted"> · {officeName(m.officeId)}</span> : null}</span>
                <span>{n.checkIns}/{n.workDays}</span>
                <span>{n.onTime}</span>
                <span>{n.checkOuts}/{n.workDays}</span>
                <span>{n.goalsTotal ? `${n.goalsDone}/${n.goalsTotal}` : "–"}</span>
              </div>
            ))}
          </div>
          <button className="primary wide" disabled={!rows.length} onClick={download}>⬇ Download spreadsheet</button>
          <p className="muted small">In: days checked in out of working days. Out: days checked out (everything finished). 🎯 weekly goals done.
            Free days and days before someone joined aren't counted. The spreadsheet opens in Excel or Google Sheets.</p>
        </>
      )}
    </div>
  );
}

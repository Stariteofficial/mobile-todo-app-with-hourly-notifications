import { useEffect, useState } from "react";
import { Goal, Task, isDoneOn, isGoalDone, parseDay, repeatLabel, weekLabel, weekOf } from "../../logic";
import { Assignment, Member, TeamState, assign, assignmentCopies, fromLabelFor, officesLedBy, unassign } from "../../team";
import { RepeatPicker } from "../RepeatPicker";

type Target = { kind: "office"; id: string } | { kind: "all" } | { kind: "people" };

/** Assign a daily task or a weekly goal to an office, everyone, or chosen people. */
/** `sponsees`: assigning as a sponsor, to the people below you in your sponsor line. */
export function AssignForm({ t, today, onDone, sponsees, preset }: { t: TeamState; today: string; onDone: () => void; sponsees?: Member[]; preset?: string[] }) {
  const me = t.me!;
  const team = t.team!;
  const owner = me.role === "owner";
  const mine = officesLedBy(me, t.offices);
  const [kind, setKind] = useState<"task" | "goal">("task");
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState<Target>(preset?.length ? { kind: "people" } : sponsees ? { kind: "all" } : { kind: "office", id: mine[0]?.id ?? "" });
  const [people, setPeople] = useState<string[]>(preset ?? []);
  const [date, setDate] = useState(today);
  const [repeatDays, setRepeatDays] = useState<number[] | null>(null);
  const [times, setTimes] = useState(1);
  const [repeat, setRepeat] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const eligible = sponsees ?? t.members.filter((m) => m.status === "active" && m.uid !== me.uid && m.role !== "owner" && mine.some((o) => o.id === m.officeId));
  const recipients =
    target.kind === "all" ? eligible
      : target.kind === "office" ? eligible.filter((m) => m.officeId === target.id)
      : eligible.filter((m) => people.includes(m.uid));
  const label = sponsees ? `${me.name.slice(0, 49)} (Sponsor)` : fromLabelFor(me, team, t.offices);
  const officeName = (id: string | null) => t.offices.find((o) => o.id === id)?.name ?? "";
  const where = target.kind === "all" ? (sponsees ? "all your people" : "everyone") : target.kind === "office" ? `everyone in ${officeName(target.id)}` : recipients.length === 1 ? recipients[0].name : `${recipients.length} people`;

  const send = async () => {
    if (!title.trim()) return setErr("Type the task first.");
    if (!recipients.length) return setErr("Choose who to send it to.");
    setBusy(true);
    setErr("");
    try {
      await assign(t.teamId!, me, label, {
        kind, title: title.trim(), recipients: recipients.map((m) => m.uid),
        date: kind === "task" ? date : null, repeatDays: kind === "task" && repeatDays?.length ? repeatDays : null,
        weekStart: kind === "goal" ? weekOf(today) : null, target: kind === "goal" ? times : null, repeat: kind === "goal" && repeat,
      });
      onDone();
    } catch (e) {
      setErr(`Couldn't send to everyone: ${e instanceof Error ? e.message : e}`);
      setBusy(false);
    }
  };

  const chip = (on: boolean) => `chip ${on ? "on" : ""}`;
  return (
    <div className="assign">
      <button className="link back" onClick={onDone}>‹ Team</button>
      <h2 className="assign-title">Assign {kind === "task" ? "a task" : "a weekly goal"}</h2>
      <div className="seg">
        <button className={kind === "task" ? "on" : ""} onClick={() => setKind("task")}>Daily task</button>
        <button className={kind === "goal" ? "on" : ""} onClick={() => setKind("goal")}>Weekly goal</button>
      </div>
      <div className="card-group pad form">
        <label>
          <span>{kind === "task" ? "Task" : "Goal"}</span>
          <input value={title} maxLength={120} placeholder={kind === "task" ? "e.g. Submit monthly sales report" : "e.g. Client visits"} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <div>
          <span className="label">Send to</span>
          {sponsees ? (
            <div className="chips">
              <button className={chip(target.kind === "all")} onClick={() => setTarget({ kind: "all" })}>All my people ({sponsees.length})</button>
              <button className={chip(target.kind === "people")} onClick={() => setTarget({ kind: "people" })}>Choose people</button>
            </div>
          ) : <>
          <div className="chips">
            {mine.map((o) => <button key={o.id} className={chip(target.kind === "office" && target.id === o.id)} onClick={() => setTarget({ kind: "office", id: o.id })}>{owner ? o.name : `All of ${o.name}`}</button>)}
            {owner && mine.length > 1 && <button className={chip(target.kind === "all")} onClick={() => setTarget({ kind: "all" })}>Everyone</button>}
            <button className={chip(target.kind === "people")} onClick={() => setTarget({ kind: "people" })}>Choose people</button>
          </div>
          {!owner && <div className="muted small">You can assign only within {officeName(me.officeId)}. {team.ownerName} can assign to every office.</div>}
          </>}
          {target.kind === "people" && (
            <div className="people">
              {eligible.length === 0 && <div className="muted small">No members yet.</div>}
              {sponsees && [...sponsees].sort((a, b) => a.name.localeCompare(b.name)).map((m) => (
                <label key={m.uid} className="check-row">
                  <input type="checkbox" checked={people.includes(m.uid)}
                    onChange={(e) => setPeople(e.target.checked ? [...people, m.uid] : people.filter((x) => x !== m.uid))} />
                  <span>{m.name}</span>
                </label>
              ))}
              {!sponsees && mine.map((o) => {
                const inO = eligible.filter((m) => m.officeId === o.id).sort((a, b) => a.name.localeCompare(b.name));
                if (!inO.length) return null;
                return (
                  <div key={o.id}>
                    {mine.length > 1 && <div className="label">{o.name}</div>}
                    {inO.map((m) => (
                      <label key={m.uid} className="check-row">
                        <input type="checkbox" checked={people.includes(m.uid)}
                          onChange={(e) => setPeople(e.target.checked ? [...people, m.uid] : people.filter((x) => x !== m.uid))} />
                        <span>{m.name}</span>
                      </label>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {kind === "task" ? (
          <>
            <label>
              <span>{repeatDays?.length ? "Starting" : "Due"}</span>
              <input type="date" value={date} min={today} onChange={(e) => setDate(e.target.value || today)} />
            </label>
            <div>
              <span className="label">Repeat (optional)</span>
              <RepeatPicker value={repeatDays} onChange={setRepeatDays} />
            </div>
          </>
        ) : (
          <>
            <div className="opt">
              <span>Times this week</span>
              <span className="stepper">
                <button type="button" onClick={() => setTimes(Math.max(1, times - 1))} aria-label="Fewer">−</button>
                <b>{times}</b>
                <button type="button" onClick={() => setTimes(Math.min(50, times + 1))} aria-label="More">+</button>
              </span>
            </div>
            <label className="check-row">
              <input type="checkbox" className="switch" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
              <span>Repeat every week</span>
            </label>
          </>
        )}
      </div>

      <div className="card-group pad preview">
        <div className="label">How members will see it</div>
        <div className="task">
          <span className="check" />
          <div className="task-main">
            <div className="task-title">{title.trim() || (kind === "task" ? "Your task" : "Your goal")}{kind === "goal" && times > 1 ? ` (0 / ${times})` : ""}</div>
            <div className="badges">
              <span className="badge from">From {label}</span>
              {kind === "task" && repeatDays?.length ? <span className="badge">↻ {repeatLabel(repeatDays)}</span> : null}
              {kind === "task" && !repeatDays?.length && date !== today && <span className="badge">from {parseDay(date).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</span>}
              {kind === "goal" && repeat && <span className="badge">↻ Every week</span>}
            </div>
          </div>
        </div>
        <div className="muted small">They can tick it off, but can't edit or delete it. It shows on their {kind === "task" ? "Today list" : "Week tab"}.</div>
      </div>

      {err && <p className="error">{err}</p>}
      <button className="primary wide" disabled={busy || !title.trim() || !recipients.length} onClick={send}>
        {busy ? "Sending…" : recipients.length ? `Send to ${recipients.length} ${recipients.length === 1 ? "person" : "people"}` : "Choose who to send it to"}
      </button>
      {recipients.length > 0 && <p className="muted small center">To {where}.</p>}
    </div>
  );
}

/** Tasks and goals you (or, for the owner, any leader) assigned, with who has done them. */
export function AssignedList({ t, list, today, onNew, limit }: { t: TeamState; list: Assignment[]; today: string; onNew?: () => void; limit?: number }) {
  const me = t.me!;
  const owner = me.role === "owner";
  const shown = owner ? list : list.filter((a) => a.by === me.uid);
  const [all, setAll] = useState(false);
  const visible = limit && !all ? shown.slice(0, limit) : shown;
  return (
    <>
      {onNew && <button className="primary wide" onClick={onNew}>+ Assign a task or weekly goal</button>}
      {shown.length === 0 && <p className="muted small">Nothing sent yet. Tap + to send a task or weekly goal.</p>}
      <div className="card-group">
        {visible.map((a) => <AssignedRow key={a.id} t={t} a={a} today={today} />)}
      </div>
      {visible.length < shown.length && <button className="link see-all" onClick={() => setAll(true)}>See all {shown.length}</button>}
    </>
  );
}

function AssignedRow({ t, a, today }: { t: TeamState; a: Assignment; today: string }) {
  const [open, setOpen] = useState(false);
  const [copies, setCopies] = useState<Record<string, Record<string, unknown> | null> | null>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    assignmentCopies(a).then((c) => { if (live) setCopies(c); });
    return () => { live = false; };
  }, [open, a]);
  const me = t.me!;
  const name = (uid: string) => t.members.find((m) => m.uid === uid)?.name ?? "Former member";
  const week = weekOf(today);
  const isDone = (c: Record<string, unknown> | null) =>
    !!c && (a.kind === "task" ? isDoneOn({ ...(c as unknown as Task), doneDates: (c.doneDates as string[]) ?? [] }, today) || (!a.repeatDays && !!c.done)
      : isGoalDone({ ...(c as unknown as Goal), counts: (c.counts as Record<string, number>) ?? {} }, week));
  const doneCount = copies ? a.recipients.filter((u) => isDone(copies[u])).length : null;
  const when = a.kind === "task"
    ? (a.repeatDays?.length ? `↻ ${repeatLabel(a.repeatDays)}` : `Due ${parseDay(a.date!).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}`)
    : `${a.target! > 1 ? `${a.target}× ` : ""}${a.repeat ? "every week" : `week of ${weekLabel(a.weekStart!)}`}`;

  return (
    <div className={`member ${open ? "open" : ""}`}>
      <button className="row member-head" onClick={() => setOpen(!open)}>
        <span className="member-name">
          {a.kind === "goal" ? "🎯 " : ""}{a.title}
          <div className="muted small">{when} · {a.recipients.length} {a.recipients.length === 1 ? "person" : "people"} · from {a.fromLabel}</div>
        </span>
        <span className="muted">{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="member-body">
          {!copies ? <div className="muted small">Loading…</div> : (
            <>
              <div className="small"><b>{doneCount} of {a.recipients.length} done</b>{a.kind === "task" && a.repeatDays?.length ? " today" : a.kind === "goal" ? " this week" : ""}</div>
              <ul className="done-by">
                {[...a.recipients].sort((x, y) => Number(isDone(copies[y])) - Number(isDone(copies[x])) || name(x).localeCompare(name(y))).map((u) => (
                  <li key={u} className="small">{isDone(copies[u]) ? "✅" : copies[u] ? "⏳" : "–"} {name(u)}</li>
                ))}
              </ul>
            </>
          )}
          {(a.by === me.uid || me.role === "owner") && (
            <div className="actions wrap">
              <button className="danger" onClick={() => { if (confirm(`Take back "${a.title}"? It disappears from everyone's lists.`)) unassign(t.teamId!, a); }}>Take back</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}


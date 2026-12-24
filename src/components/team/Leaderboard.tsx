import { useState } from "react";
import { BoardEntry, rankBoard, weekOf } from "../../logic";
import { TeamState, leaveBoard, useBoard } from "../../team";

/**
 * This week's leaderboard: opt-in, resets every Monday. Ranked by consistency (check-outs out of working days),
 * then on-time check-ins, then weekly goals. Shows the top 5 and your own place.
 */
export function Leaderboard({ t, uid, today, onBoard, onJoin }: { t: TeamState; uid: string; today: string; onBoard?: boolean | null; onJoin?: () => void }) {
  const entries = useBoard(t.teamId, t.me?.status === "active");
  const myOffice = t.me?.officeId ?? null;
  const [scope, setScope] = useState<"team" | "office">("team");
  const ranked = rankBoard(entries.filter((e) => scope === "team" || e.officeId === myOffice), weekOf(today));
  const top = ranked.slice(0, 5);
  const myPlace = ranked.findIndex((e) => e.uid === uid);
  const listed = entries.some((e) => e.uid === uid);
  const medal = (i: number) => ["🥇", "🥈", "🥉"][i] ?? `${i + 1}`;
  const row = (e: BoardEntry, i: number) => (
    <div key={e.uid} className={`row board-row ${e.uid === uid ? "me" : ""}`}>
      <span className="board-place">{medal(i)}</span>
      <span className="board-name">{e.uid === uid ? "You" : e.name}<span className="small muted"> · {t.offices.find((o) => o.id === e.officeId)?.name ?? ""}</span></span>
      <span className="small board-nums">✅ {e.outs}/{e.days} · ⏰ {e.onTime} · 🎯 {e.goalsDone}</span>
    </div>
  );
  return (
    <div className="leaderboard">
      <h3 className="history-h">🏅 This week's leaderboard</h3>
      {myOffice && (
        <div className="seg small">
          <button className={scope === "team" ? "on" : ""} onClick={() => setScope("team")}>Whole team</button>
          <button className={scope === "office" ? "on" : ""} onClick={() => setScope("office")}>My office</button>
        </div>
      )}
      <div className="card-group">
        {top.length === 0 && <div className="row"><span className="muted small">No one on the board yet this week.</span></div>}
        {top.map(row)}
        {myPlace >= 5 && <>{<div className="row board-gap">⋯</div>}{row(ranked[myPlace], myPlace)}</>}
      </div>
      <p className="muted small">✅ check-outs out of working days · ⏰ on-time check-ins · 🎯 weekly goals done. Resets every Monday. Only people who choose to join are shown.</p>
      {onBoard === false && !listed && onJoin && <button className="primary wide" onClick={onJoin}>Join the leaderboard</button>}
      {(onBoard || (onJoin && listed)) && <button className="link" onClick={() => { if (confirm("Leave the leaderboard? Your numbers will be removed.")) leaveBoard(t.teamId!, uid); }}>Leave the leaderboard</button>}
    </div>
  );
}

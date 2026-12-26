import { ReactNode, useState } from "react";

// The welcome tour (shown once per device, and from Settings → Help & guide) and the help page.

export const TOUR_SEEN = "lumitrack.tourSeen";
export const tourSeen = () => localStorage.getItem(TOUR_SEEN) === "1";

const Check = ({ done }: { done?: boolean }) => <span className={`g-ck ${done ? "done" : ""}`} />;

const SLIDES: { title: string; text: ReactNode; art: ReactNode }[] = [
  {
    title: "Plan your day",
    text: <>Add today's tasks, then tap <b>Post today's list</b> to check in. Star what matters most.</>,
    art: (
      <div className="g-card">
        <div className="g-row muted">Add a task…<span className="g-add">Add</span></div>
        <div className="g-row"><Check />Call 5 prospects<span className="g-star">★</span></div>
        <div className="g-row"><Check />Visit 2 clients</div>
        <div className="g-pad"><div className="g-pill">Post today's list</div></div>
      </div>
    ),
  },
  {
    title: "Tick them off",
    text: <>Finish everything and you're checked out for the day. Swipe a task left to delete it.</>,
    art: (
      <div className="g-stack">
        <div className="g-pill green">🏁 Checked out at 4:52 PM. Well done!</div>
        <div className="g-card">
          <div className="g-row"><Check done /><s>Call 5 prospects</s></div>
          <div className="g-row g-swipe"><span className="g-slid"><Check />Buy ink</span><span className="g-del">Delete</span></div>
        </div>
        <div className="g-hint">← swipe left to delete</div>
      </div>
    ),
  },
  {
    title: "Set weekly goals",
    text: <>In <b>Week</b>, set goals like “Visit 5 clients” and tap <b>+1</b> as you go.</>,
    art: (
      <div className="g-card">
        <div className="g-row g-col">
          <div className="g-split"><b>Visit 5 clients</b><span className="muted">3 / 5</span></div>
          <div className="g-bar">{[1, 1, 1, 0, 0].map((x, i) => <i key={i} className={x ? "on" : ""} />)}</div>
          <div className="g-split"><span /><span className="g-plus">+1</span></div>
        </div>
        <div className="g-row g-split"><span>Gym <span className="g-tag">↻ Every week</span></span><span className="muted">2 / 3</span></div>
      </div>
    ),
  },
  {
    title: "You and your team",
    text: <>In <b>Settings</b>, join with your office's code, add your sponsor and a photo so the team knows you.</>,
    art: (
      <div className="g-card">
        <div className="g-row"><span className="g-face">📷</span><div><b>Add your photo</b><div className="muted small">So the team recognizes you</div></div></div>
        <div className="g-row"><span className="g-face">🤝</span><div><b>Add your sponsor</b><div className="muted small">With their sponsor code</div></div></div>
        <div className="g-row"><span className="g-face">🔑</span><div><b>Join a team</b><div className="muted small">With your office's code</div></div></div>
      </div>
    ),
  },
  {
    title: "You're all set",
    text: <>Reminders will nudge you through the day. You can replay this guide any time in Settings.</>,
    art: (
      <div className="g-stack">
        <div className="g-card g-row">🔔<div><b>LumiTrack</b><div className="muted small">Check in by 12 PM: post today's list</div></div></div>
        <div className="g-card g-row">❓<div><b>Help &amp; guide</b><div className="muted small">Always in Settings</div></div></div>
      </div>
    ),
  },
];

/** Full-screen welcome tour: five screens, Next / Skip, then Get started. */
export function Tour({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [x0, setX0] = useState<number | null>(null);
  const last = i === SLIDES.length - 1;
  const finish = () => { localStorage.setItem(TOUR_SEEN, "1"); onDone(); };
  const s = SLIDES[i];
  return (
    <div className="tour" role="dialog" aria-label="Welcome to LumiTrack"
      onTouchStart={(e) => setX0(e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (x0 === null) return;
        const dx = e.changedTouches[0].clientX - x0;
        if (dx < -50 && !last) setI(i + 1);
        if (dx > 50 && i > 0) setI(i - 1);
        setX0(null);
      }}>
      <div className="tour-art">
        {!last && <button className="tour-skip" onClick={finish}>Skip</button>}
        <div className="tour-art-inner" key={i}>{s.art}</div>
      </div>
      <div className="tour-text" key={"t" + i}>
        <h2>{s.title}</h2>
        <p>{s.text}</p>
      </div>
      <div className="tour-foot">
        <div className="tour-dots">{SLIDES.map((_, n) => <button key={n} className={n === i ? "on" : ""} aria-label={`Screen ${n + 1}`} onClick={() => setI(n)} />)}</div>
        <button className="primary" onClick={() => (last ? finish() : setI(i + 1))}>{last ? "Get started" : "Next"}</button>
      </div>
    </div>
  );
}

const FAQ: [string, ReactNode][] = [
  ["How do I check in?", <>Add today's tasks on <b>Today</b>, then tap <b>Post today's list</b>. Do it before your office's check-in time.</>],
  ["How do I check out?", <>Tick off everything on today's list. You're checked out as soon as the last task is done.</>],
  ["How do I delete a task?", <>Swipe it left and tap <b>Delete</b>, or swipe further. Tap <b>Undo</b> within 5 seconds if you change your mind.</>],
  ["What does “From [name]” mean?", <>A leader or your sponsor sent you that task or goal. Only they can change or remove it; you tick it off.</>],
  ["How do I add my sponsor?", <>Ask them for their sponsor code. Then go to <b>Settings → My sponsor → Add my sponsor</b> and enter it. They accept on their Today screen.</>],
  ["How do I change my photo?", <>Go to <b>Settings</b>, under Team, and tap your circle or <b>Change photo</b>.</>],
  ["Who can see my tasks?", <>Your office's team leader, the overall team leader and, once they accept, your sponsor and the people above them. Nobody outside the team.</>],
  ["I forgot my password", <>On the sign-in screen, tap <b>Forgot password?</b> and a reset link is emailed to you.</>],
];

/** Settings → Help & guide. */
export function HelpView({ onBack, onTour }: { onBack: () => void; onTour: () => void }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="settings help">
      <button className="link back" onClick={onBack}>‹ Settings</button>
      <h2 className="help-title">Help &amp; guide</h2>
      <div className="card-group">
        <div className="row">
          <span className="help-tour"><span className="help-wave">👋</span><span><b>Take the tour again</b><div className="muted small">5 quick screens</div></span></span>
          <button className="primary" onClick={onTour}>Start</button>
        </div>
      </div>
      <h2>How do I…?</h2>
      <div className="card-group faq">
        {FAQ.map(([q, a], n) => (
          <div key={n} className={`faq-item ${open === n ? "open" : ""}`}>
            <button className="row faq-q" aria-expanded={open === n} onClick={() => setOpen(open === n ? null : n)}>
              <span>{q}</span><span className="muted">{open === n ? "▴" : "▾"}</span>
            </button>
            {open === n && <div className="faq-a">{a}</div>}
          </div>
        ))}
      </div>
      <p className="muted small center">Still stuck? Ask your team leader.</p>
    </div>
  );
}

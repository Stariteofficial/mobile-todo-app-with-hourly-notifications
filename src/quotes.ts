// Short quotes to keep morale up. Attributions are included only where the source is well
// established; proverbs are marked as such, and lines without an author are LumiTrack's own.

export interface Quote {
  text: string;
  by?: string;
}

const P = "Proverb";

/** Everyday encouragement: persistence, progress, effort. */
export const QUOTES: Quote[] = [
  { text: "Fall seven times, stand up eight.", by: "Japanese proverb" },
  { text: "A journey of a thousand miles begins with a single step.", by: "Laozi" },
  { text: "We are what we repeatedly do. Excellence, then, is not an act, but a habit.", by: "Will Durant" },
  { text: "Ever tried. Ever failed. No matter. Try again. Fail again. Fail better.", by: "Samuel Beckett" },
  { text: "Only those who will risk going too far can possibly find out how far one can go.", by: "T. S. Eliot" },
  { text: "You miss 100% of the shots you don't take.", by: "Wayne Gretzky" },
  { text: "I've failed over and over and over again in my life. And that is why I succeed.", by: "Michael Jordan" },
  { text: "The best time to plant a tree was 20 years ago. The second best time is now.", by: P },
  { text: "Do what you can, with what you have, where you are.", by: "Theodore Roosevelt" },
  { text: "Well done is better than well said.", by: "Benjamin Franklin" },
  { text: "Rome wasn't built in a day.", by: P },
  { text: "Little by little, one travels far.", by: P },
  { text: "Slow and steady wins the race.", by: "Aesop" },
  { text: "Hard work beats talent when talent doesn't work hard.", by: "Tim Notke" },
  { text: "Success is the sum of small efforts, repeated day in and day out." },
  { text: "Our greatest glory is not in never falling, but in rising every time we fall.", by: "Oliver Goldsmith" },
  { text: "Failure is simply the opportunity to begin again, this time more intelligently.", by: "Henry Ford" },
  { text: "Genius is one percent inspiration and ninety-nine percent perspiration.", by: "Thomas Edison" },
  { text: "Be not afraid of going slowly; be afraid only of standing still.", by: "Chinese proverb" },
  { text: "The only way to do great work is to love what you do.", by: "Steve Jobs" },
  { text: "I am not afraid of storms, for I am learning how to sail my ship.", by: "Louisa May Alcott" },
  { text: "Start where you are. Use what you have. Do what you can." },
  { text: "The harder the conflict, the more glorious the triumph.", by: "Thomas Paine" },
  { text: "Champions keep playing until they get it right.", by: "Billie Jean King" },
  { text: "Motivation is what gets you started. Habit is what keeps you going.", by: "Jim Ryun" },
  { text: "What you do every day matters more than what you do once in a while.", by: "Gretchen Rubin" },
  { text: "Fortune favours the bold.", by: "Latin proverb" },
  { text: "Where there's a will, there's a way.", by: P },
  { text: "Courage is grace under pressure.", by: "Ernest Hemingway" },
  { text: "The man who moves a mountain begins by carrying away small stones.", by: P },
  { text: "Perseverance is not a long race; it is many short races one after another.", by: "Walter Elliot" },
  { text: "Doubt kills more dreams than failure ever will.", by: "Suzy Kassem" },
  { text: "Done is better than perfect." },
  { text: "Small steps every day." },
  { text: "Progress, not perfection." },
  { text: "One task at a time. You've got this." },
  { text: "Every tick is a vote for the person you want to become." },
  { text: "Discipline is choosing what you want most over what you want now." },
  { text: "You don't have to be fast. You just have to keep going." },
  { text: "A little progress each day adds up to big results." },
  { text: "Start before you feel ready." },
  { text: "The hardest part is starting. You already did that." },
  { text: "Focus on the next step, not the whole staircase." },
  { text: "Consistency beats intensity." },
  { text: "Your future self is watching. Make them proud." },
  { text: "Mistakes are proof that you're trying." },
  { text: "Every expert was once a beginner." },
  { text: "Great things are built one ordinary day at a time." },
  { text: "Don't count the days. Make the days count." },
  { text: "Today's effort is tomorrow's result." },
  { text: "Show up. Even on the hard days, especially on the hard days." },
  { text: "Setbacks are setups for comebacks." },
  { text: "Failure isn't the opposite of success; it's part of it." },
  { text: "You are capable of more than you think." },
  { text: "Make it happen, one checkbox at a time." },
  { text: "Celebrate small wins. They lead to big ones." },
  { text: "Dream big. Start small. Act now." },
  { text: "The best way out is always through.", by: "Robert Frost" },
  { text: "It's not about having time. It's about making time." },
  { text: "Work hard in silence. Let success make the noise." },
  { text: "Your only competition is who you were yesterday." },
  { text: "Push yourself, because no one else is going to do it for you." },
  { text: "Difficult roads often lead to beautiful destinations." },
  { text: "Energy flows where focus goes." },
  { text: "Turn 'someday' into 'today'." },
  { text: "Done today beats perfect tomorrow." },
  { text: "Be stubborn about your goals and flexible about your methods." },
  { text: "Effort compounds. Keep stacking it." },
  { text: "Fail forward." },
  { text: "Keep your eyes on the stars and your feet on the ground.", by: "Theodore Roosevelt" },
  { text: "The secret is to keep going when it would be easy to stop." },
  { text: "You've survived 100% of your hardest days so far." },
  { text: "Courage doesn't always roar. Sometimes it's the quiet voice saying 'I'll try again tomorrow'.", by: "Mary Anne Radmacher" },
  { text: "Don't watch the clock; do what it does. Keep going." },
  { text: "Big journeys begin with small steps." },
  { text: "Believe in the work. The results will follow." },
  { text: "The more you do, the more you can do." },
  { text: "Clear the list, clear the mind." },
  { text: "Every day is a fresh start." },
  { text: "A goal is a dream with a deadline." },
  { text: "Hard days build strong people." },
  { text: "Growth begins at the end of your comfort zone." },
  { text: "Good things take time. Keep going." },
  { text: "Fortune grows where effort is planted." },
  { text: "Patience and persistence beat talent and luck." },
  { text: "Winners are losers who got up and gave it one more try." },
  { text: "Small habits, big changes." },
  { text: "Discipline today, freedom tomorrow." },
  { text: "You're one decision away from a different day." },
  { text: "Done is a beautiful word." },
  { text: "Make today the day you didn't give up." },
  { text: "Keep showing up. That's the whole secret." },
  { text: "What you plant today, you harvest tomorrow." },
  { text: "Each step forward counts, no matter how small." },
  { text: "Every master was once a disaster." },
];

/** When everything on the list is done. */
export const ALL_DONE: Quote[] = [
  { text: "All done. That's what consistency looks like. 🎉" },
  { text: "List cleared! Enjoy the rest of your day." },
  { text: "Well done is better than well said.", by: "Benjamin Franklin" },
  { text: "You did what you said you'd do. That's rare. Be proud." },
  { text: "Another day won. See you tomorrow, champion." },
  { text: "Everything ticked off. Rest well, you earned it." },
  { text: "Success is the sum of small efforts, repeated day in and day out." },
];

/** When tasks were carried over from earlier days. */
export const KEEP_GOING: Quote[] = [
  { text: "Fall seven times, stand up eight.", by: "Japanese proverb" },
  { text: "Yesterday is gone. Today is a fresh page." },
  { text: "Failure is simply the opportunity to begin again, this time more intelligently.", by: "Henry Ford" },
  { text: "A setback is just a setup for a comeback." },
  { text: "Pick one thing. Finish it. Then the next." },
  { text: "Be not afraid of going slowly; be afraid only of standing still.", by: "Chinese proverb" },
];

export type QuoteMood = "normal" | "allDone" | "keepGoing";

export function poolFor(mood: QuoteMood): Quote[] {
  return mood === "allDone" ? ALL_DONE : mood === "keepGoing" ? [...KEEP_GOING, ...QUOTES] : QUOTES;
}

export function randomQuote(mood: QuoteMood, not?: Quote): Quote {
  const pool = poolFor(mood).filter((q) => q !== not);
  return pool[Math.floor(Math.random() * pool.length)];
}

export function formatQuote(q: Quote): string {
  return `“${q.text}”${q.by ? ` — ${q.by}` : ""}`;
}

/** Short ones (fit the small 2×2 widget). */
export const SHORT = (q: Quote) => q.text.length <= 42;

export function quoteOn(): boolean {
  return localStorage.getItem("quotes") !== "off";
}

export function setQuoteOn(on: boolean) {
  localStorage.setItem("quotes", on ? "on" : "off");
  window.dispatchEvent(new Event(QUOTES_CHANGED));
}

export const QUOTES_CHANGED = "lumitrack:quotes";

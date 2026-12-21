// Small sounds generated with the Web Audio API (no audio files needed).

let ctx: AudioContext | null = null;

export function soundOn(): boolean {
  return localStorage.getItem("sound") !== "off";
}

export function setSoundOn(on: boolean) {
  localStorage.setItem("sound", on ? "on" : "off");
}

function tone(freq: number, start: number, duration: number, volume: number, type: OscillatorType = "sine") {
  ctx ??= new AudioContext();
  const t = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + duration + 0.02);
}

/** A soft "tick" when a task is ticked off. */
export function playTick() {
  if (!soundOn()) return;
  try {
    tone(880, 0, 0.12, 0.18);
    tone(1320, 0.05, 0.16, 0.12);
  } catch { /* audio not available */ }
}

/** A little chime when the last task of the day is done. */
export function playAllDone() {
  if (!soundOn()) return;
  try {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.12 + i * 0.09, 0.45, 0.14));
  } catch { /* audio not available */ }
}

import { WEEKDAYS } from "../logic";

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const PRESETS: [string, number[] | null][] = [
  ["Once", null],
  ["Every day", [0, 1, 2, 3, 4, 5, 6]],
  ["Weekdays", [1, 2, 3, 4, 5]],
];

export function RepeatPicker({ value, onChange }: { value: number[] | null; onChange: (v: number[] | null) => void }) {
  const set = new Set(value ?? []);
  const same = (a: number[] | null) => JSON.stringify([...(a ?? [])].sort()) === JSON.stringify([...set].sort());
  const toggle = (d: number) => {
    set.has(d) ? set.delete(d) : set.add(d);
    onChange(set.size ? [...set] : null);
  };
  return (
    <div className="repeat">
      <div className="chips">
        {PRESETS.map(([label, days]) => (
          <button type="button" key={label} className={`chip ${same(days) ? "on" : ""}`} onClick={() => onChange(days)}>{label}</button>
        ))}
      </div>
      <div className="chips weekdays">
        {ORDER.map((d) => (
          <button type="button" key={d} className={`chip day ${set.has(d) ? "on" : ""}`} onClick={() => toggle(d)}>
            {WEEKDAYS[d][0]}
          </button>
        ))}
      </div>
    </div>
  );
}

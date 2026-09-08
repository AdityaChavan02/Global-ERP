/**
 * Shell backdrop (TRIAL) - the deep colourful ground behind the shell cards.
 * See styles/canvas.css. Persisted per-device in localStorage; applied as
 * `data-canvas` on <html>.
 */
export type Backdrop = "off" | "aurora" | "ember" | "deep";

export const BACKDROPS: { value: Backdrop; label: string; hint: string }[] = [
  { value: "aurora", label: "Aurora", hint: "Violet, pink and blue on near-black. The ClickUp-style default." },
  { value: "ember", label: "Ember", hint: "Warm coral and amber. Higher energy." },
  { value: "deep", label: "Deep", hint: "Cool indigo, blue and teal. Calmer, easiest for long sessions." },
  { value: "off", label: "Off", hint: "Plain neutral ground." },
];

const KEY = "globalerp.backdrop";
const DEFAULT: Backdrop = "aurora";
const VALID = new Set<Backdrop>(["off", "aurora", "ember", "deep"]);

export function getBackdrop(): Backdrop {
  try {
    const v = localStorage.getItem(KEY);
    if (v && VALID.has(v as Backdrop)) return v as Backdrop;
  } catch { /* private mode */ }
  return DEFAULT;
}

export function applyBackdrop(next?: Backdrop): void {
  const v = next ?? getBackdrop();
  try {
    if (typeof document !== "undefined") document.documentElement.dataset.canvas = v;
  } catch { /* ignore */ }
}

export function setBackdrop(v: Backdrop): void {
  try { localStorage.setItem(KEY, v); } catch { /* private mode */ }
  applyBackdrop(v);
}

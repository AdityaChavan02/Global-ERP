/**
 * Shell backdrop (TRIAL) - the deep ground behind the shell cards.
 * See styles/canvas.css. Persisted per-device in localStorage; applied as
 * `data-canvas` on <html>.
 */
export type Backdrop =
  | "off"
  | "prism" | "cobalt" | "ember" | "deep"
  | "ink" | "midnight" | "forest" | "plum";

export const BACKDROPS: { value: Backdrop; label: string; hint: string; group: "glow" | "solid" | "off" }[] = [
  { value: "off", label: "Off", hint: "Plain neutral ground.", group: "off" },

  { value: "prism", label: "Prism", hint: "Soft lavender, rose, sand and sky wash at the top and bottom on white. A lighter take on the ClickUp ground.", group: "glow" },
  { value: "cobalt", label: "Cobalt", hint: "Blue-only glow on black. Calm, focused, no warm tones.", group: "glow" },
  { value: "ember", label: "Ember", hint: "Warm coral and amber glow. Higher energy.", group: "glow" },
  { value: "deep", label: "Deep", hint: "Cool indigo, blue and teal glow. Easiest for long sessions.", group: "glow" },

  { value: "ink", label: "Ink", hint: "Flat near-black. Maximum card contrast, no colour.", group: "solid" },
  { value: "midnight", label: "Midnight", hint: "Flat deep navy blue.", group: "solid" },
  { value: "forest", label: "Forest", hint: "Flat deep green.", group: "solid" },
  { value: "plum", label: "Plum", hint: "Flat deep purple.", group: "solid" },
];

const KEY = "globalerp.backdrop";
const DEFAULT: Backdrop = "prism";
const VALID = new Set<Backdrop>(BACKDROPS.map((b) => b.value));

export function getBackdrop(): Backdrop {
  try {
    const v = localStorage.getItem(KEY);
    // "aurora" / "blueprint" were earlier defaults; fold them onto Prism.
    if (v === "aurora" || v === "blueprint") return "prism";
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

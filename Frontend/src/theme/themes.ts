/**
 * Full product themes. A theme is a complete surface palette for light AND
 * dark; picking one rewrites the theme.css tokens live for the whole app.
 *
 * "Global-ERP" is the built-in default and overrides nothing - it IS theme.css.
 * Every other theme supplies the ~20 surface tokens below for both modes;
 * anything it does not name (the primary ramp, the always-dark rail) keeps
 * Global-ERP's value. Palettes here are all contrast-checked sources
 * (Nord, Rose Pine) - keep it that way when adding more.
 */

export interface ThemePalette {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  popover?: string;
  popoverForeground?: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  accentForeground: string;
  destructive?: string;
  destructiveForeground?: string;
  border: string;
  input: string;
  inputBackground: string;
  ring: string;
}

export interface AppTheme {
  id: string;
  name: string;
  /** Short line shown under the name in the gallery. */
  blurb: string;
  /** true for the built-in that maps straight to theme.css. */
  builtInDefault?: boolean;
  /** true for a user-made / uploaded theme kept in localStorage. */
  custom?: boolean;
  light: ThemePalette;
  dark: ThemePalette;
}

/** theme.css var name for each palette key. Keys not listed here fall back to
 *  the same value (e.g. sidebar = card) inside {@link paletteToCss}. */
const VAR: Record<keyof ThemePalette, string> = {
  background: "--background",
  foreground: "--foreground",
  card: "--card",
  cardForeground: "--card-foreground",
  popover: "--popover",
  popoverForeground: "--popover-foreground",
  primary: "--primary",
  primaryForeground: "--primary-foreground",
  secondary: "--secondary",
  secondaryForeground: "--secondary-foreground",
  muted: "--muted",
  mutedForeground: "--muted-foreground",
  accent: "--accent",
  accentForeground: "--accent-foreground",
  destructive: "--destructive",
  destructiveForeground: "--destructive-foreground",
  border: "--border",
  input: "--input",
  inputBackground: "--input-background",
  ring: "--ring",
};

export function paletteToCss(p: ThemePalette): string {
  const out: string[] = [];
  (Object.keys(VAR) as (keyof ThemePalette)[]).forEach((k) => {
    const v = p[k];
    if (v) out.push(`${VAR[k]}:${v};`);
  });
  const popover = p.popover ?? p.card;
  const popoverFg = p.popoverForeground ?? p.cardForeground;
  // Keep the surrounding surfaces coherent with the theme's card/border.
  out.push(`--popover:${popover};`);
  out.push(`--popover-foreground:${popoverFg};`);
  out.push(`--sidebar:${p.card};`);
  out.push(`--sidebar-foreground:${p.cardForeground};`);
  out.push(`--sidebar-border:${p.border};`);
  out.push(`--sidebar-accent:${p.muted};`);
  out.push(`--sidebar-accent-foreground:${p.accentForeground};`);
  out.push(`--sidebar-primary:${p.primary};`);
  out.push(`--sidebar-primary-foreground:${p.primaryForeground};`);
  out.push(`--table-header:${p.muted};`);
  return out.join("");
}

export const BUILTIN_THEMES: AppTheme[] = [
  {
    id: "globalerp",
    name: "Global-ERP",
    blurb: "The default. Brand navy on a cool near-white.",
    builtInDefault: true,
    // Not used - Global-ERP maps straight to theme.css. Filled so the swatch
    // preview has something to draw.
    light: {
      background: "#f0f1f4", foreground: "#2b2d3a", card: "#ffffff", cardForeground: "#2b2d3a",
      primary: "#2f2f86", primaryForeground: "#ffffff", secondary: "#e9eaee", secondaryForeground: "#2b2d3a",
      muted: "#eceef2", mutedForeground: "#565a67", accent: "#eceef2", accentForeground: "#2b2d3a",
      border: "#e3e6ec", input: "#dfe2e9", inputBackground: "#ffffff", ring: "#5b7fc7",
    },
    dark: {
      background: "#181920", foreground: "#e9eaef", card: "#26272e", cardForeground: "#e9eaef",
      primary: "#7d9ad0", primaryForeground: "#ffffff", secondary: "#292b33", secondaryForeground: "#e9eaef",
      muted: "#31333c", mutedForeground: "#a9adb8", accent: "#3a4a72", accentForeground: "#eef2fb",
      border: "#3a3d4a", input: "#3d4049", inputBackground: "#292b33", ring: "#8fabd6",
    },
  },
  {
    id: "nord",
    name: "Nord",
    blurb: "Arctic blue-greys. Polar Night and Snow Storm.",
    light: {
      background: "#eceff4", foreground: "#2e3440", card: "#ffffff", cardForeground: "#2e3440",
      primary: "#5e81ac", primaryForeground: "#ffffff", secondary: "#e5e9f0", secondaryForeground: "#2e3440",
      muted: "#e5e9f0", mutedForeground: "#4c566a", accent: "#d8dee9", accentForeground: "#2e3440",
      destructive: "#bf616a", destructiveForeground: "#ffffff",
      border: "#d8dee9", input: "#d8dee9", inputBackground: "#ffffff", ring: "#5e81ac",
    },
    dark: {
      background: "#2e3440", foreground: "#eceff4", card: "#3b4252", cardForeground: "#eceff4",
      primary: "#88c0d0", primaryForeground: "#2e3440", secondary: "#434c5e", secondaryForeground: "#eceff4",
      muted: "#434c5e", mutedForeground: "#d8dee9", accent: "#5e81ac", accentForeground: "#eceff4",
      destructive: "#bf616a", destructiveForeground: "#2e3440",
      border: "#4c566a", input: "#434c5e", inputBackground: "#3b4252", ring: "#88c0d0",
    },
  },
  {
    id: "rose-pine",
    name: "Rose Pine",
    blurb: "Muted plum and pine. Dawn and Moon.",
    light: {
      background: "#faf4ed", foreground: "#575279", card: "#fffaf3", cardForeground: "#575279",
      popover: "#f2e9e1",
      primary: "#907aa9", primaryForeground: "#ffffff", secondary: "#f2e9e1", secondaryForeground: "#575279",
      muted: "#f2e9e1", mutedForeground: "#797593", accent: "#286983", accentForeground: "#ffffff",
      destructive: "#b4637a", destructiveForeground: "#ffffff",
      border: "#dfdad9", input: "#dfdad9", inputBackground: "#fffaf3", ring: "#907aa9",
    },
    dark: {
      background: "#191724", foreground: "#e0def4", card: "#1f1d2e", cardForeground: "#e0def4",
      popover: "#26233a",
      primary: "#c4a7e7", primaryForeground: "#191724", secondary: "#26233a", secondaryForeground: "#e0def4",
      muted: "#26233a", mutedForeground: "#908caa", accent: "#31748f", accentForeground: "#e0def4",
      destructive: "#eb6f92", destructiveForeground: "#191724",
      border: "#403d52", input: "#26233a", inputBackground: "#1f1d2e", ring: "#c4a7e7",
    },
  },
];

const STORAGE_KEY = "globalerp.theme.id";
const CUSTOM_KEY = "globalerp.theme.custom";
const STYLE_EL_ID = "globalerp-theme-vars";

export function getCustomThemes(): AppTheme[] {
  try {
    const raw = localStorage.getItem(CUSTOM_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AppTheme[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomThemes(themes: AppTheme[]): void {
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(themes));
  } catch {
    /* private mode */
  }
}

export function allThemes(): AppTheme[] {
  return [...BUILTIN_THEMES, ...getCustomThemes()];
}

/** Add or replace a custom theme, then let the gallery know. Returns the id. */
export function upsertCustomTheme(theme: AppTheme): string {
  const others = getCustomThemes().filter((t) => t.id !== theme.id);
  saveCustomThemes([...others, { ...theme, custom: true }]);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("globalerp:themes-changed"));
  return theme.id;
}

export function removeCustomTheme(id: string): void {
  saveCustomThemes(getCustomThemes().filter((t) => t.id !== id));
  if (typeof window !== "undefined") window.dispatchEvent(new Event("globalerp:themes-changed"));
}

export function slugifyThemeId(name: string): string {
  const base = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "theme";
  const taken = new Set(allThemes().map((t) => t.id));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

export function themeById(id: string | null | undefined): AppTheme {
  return allThemes().find((t) => t.id === id) ?? BUILTIN_THEMES[0];
}

export function getSavedThemeId(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) || "globalerp";
  } catch {
    return "globalerp";
  }
}

export function persistThemeId(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* private mode */
  }
}

/** Inject / clear the live token overrides for a theme. Global-ERP clears them. */
export function applyTheme(theme: AppTheme): void {
  if (typeof document === "undefined") return;
  let el = document.getElementById(STYLE_EL_ID) as HTMLStyleElement | null;
  if (theme.builtInDefault) {
    if (el) el.textContent = "";
    return;
  }
  if (!el) {
    el = document.createElement("style");
    el.id = STYLE_EL_ID;
    document.head.appendChild(el);
  }
  el.textContent =
    `:root{${paletteToCss(theme.light)}}` +
    `:root.dark{${paletteToCss(theme.dark)}}`;
}

/** Call once at startup so a saved non-default theme is live before paint. */
export function applySavedTheme(): void {
  applyTheme(themeById(getSavedThemeId()));
}

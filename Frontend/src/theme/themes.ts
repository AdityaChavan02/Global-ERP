/**
 * Full product themes. A theme is a complete surface palette for light AND
 * dark; picking one rewrites the theme.css / aesthetic.css tokens live for the
 * whole app - surfaces, the primary tint ramp, the chart palette, the focus /
 * active glow hue, and the always-dark left icon rail.
 *
 * "Global-ERP" is the built-in default and overrides nothing - it IS theme.css.
 * Every other theme authors the ~15 core tokens below for both modes; the
 * rest (primary ramp, chart ramp, rail, glow) is derived from those with CSS
 * `color-mix()` at inject time - see {@link paletteToCss} / {@link railToCss}.
 *
 * The bundled non-Global-ERP palettes are all well-known open-source colour
 * schemes used verbatim from their published specs (Catppuccin, Nord, Tokyo
 * Night, ...). Keep new additions to contrast-checked sources.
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
  /** 5-6 categorical data colours (--chart-1..6). Optional - a spread is
   *  derived from primary / accent / ring when absent. */
  chart?: string[];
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

/** theme.css var name for each palette key. Keys not listed here are handled
 *  explicitly in {@link paletteToCss} (or derived). */
const VAR: Partial<Record<keyof ThemePalette, string>> = {
  background: "--background",
  foreground: "--foreground",
  card: "--card",
  cardForeground: "--card-foreground",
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
  ring: "--ring",
};

/** --primary-50..900, light mode: 50 lightest -> 900 darkest, anchored at 600. */
const LIGHT_RAMP: [string, string][] = [
  ["--primary-50", "color-mix(in oklch, var(--primary) 10%, white)"],
  ["--primary-100", "color-mix(in oklch, var(--primary) 18%, white)"],
  ["--primary-200", "color-mix(in oklch, var(--primary) 30%, white)"],
  ["--primary-300", "color-mix(in oklch, var(--primary) 48%, white)"],
  ["--primary-400", "color-mix(in oklch, var(--primary) 68%, white)"],
  ["--primary-500", "color-mix(in oklch, var(--primary) 84%, white)"],
  ["--primary-600", "var(--primary)"],
  ["--primary-700", "color-mix(in oklch, var(--primary) 80%, black)"],
  ["--primary-800", "color-mix(in oklch, var(--primary) 58%, black)"],
  ["--primary-900", "color-mix(in oklch, var(--primary) 40%, black)"],
];

/** --primary-50..900, dark mode: 50 darkest -> 900 lightest, anchored at 600. */
const DARK_RAMP: [string, string][] = [
  ["--primary-50", "color-mix(in oklch, var(--primary) 12%, black)"],
  ["--primary-100", "color-mix(in oklch, var(--primary) 20%, black)"],
  ["--primary-200", "color-mix(in oklch, var(--primary) 34%, black)"],
  ["--primary-300", "color-mix(in oklch, var(--primary) 52%, black)"],
  ["--primary-400", "color-mix(in oklch, var(--primary) 74%, black)"],
  ["--primary-500", "color-mix(in oklch, var(--primary) 90%, black)"],
  ["--primary-600", "var(--primary)"],
  ["--primary-700", "color-mix(in oklch, var(--primary) 78%, white)"],
  ["--primary-800", "color-mix(in oklch, var(--primary) 54%, white)"],
  ["--primary-900", "color-mix(in oklch, var(--primary) 32%, white)"],
];

/** --chart-seq-1..6 sequential ramp (heatmaps): card surface -> primary. */
const CHART_SEQ: [string, string][] = [
  ["--chart-seq-1", "color-mix(in oklch, var(--primary) 12%, var(--card))"],
  ["--chart-seq-2", "color-mix(in oklch, var(--primary) 28%, var(--card))"],
  ["--chart-seq-3", "color-mix(in oklch, var(--primary) 46%, var(--card))"],
  ["--chart-seq-4", "color-mix(in oklch, var(--primary) 66%, var(--card))"],
  ["--chart-seq-5", "color-mix(in oklch, var(--primary) 84%, var(--card))"],
  ["--chart-seq-6", "var(--primary)"],
];

/** --chart-1..6 categorical palette: the theme's own set, or a derived spread. */
function chartVars(p: ThemePalette): string {
  const c =
    p.chart && p.chart.length > 0
      ? p.chart
      : [
          p.primary,
          p.accent,
          `color-mix(in oklch, ${p.primary} 55%, ${p.accent})`,
          p.ring,
          `color-mix(in oklch, ${p.accent} 60%, ${p.primary})`,
          p.destructive ?? p.primary,
        ];
  let out = "";
  for (let i = 0; i < 6; i++) out += `--chart-${i + 1}:${c[i % c.length]};`;
  return out;
}

/**
 * The left icon rail stays dark in BOTH modes (it is the app's fixed chrome
 * edge), so its tokens come from the theme's dark palette regardless of the
 * active mode.
 */
export function railToCss(d: ThemePalette): string {
  return (
    `--rail:color-mix(in oklch, ${d.background} 92%, black);` +
    `--rail-foreground:${d.mutedForeground};` +
    `--rail-muted:color-mix(in oklch, ${d.mutedForeground} 62%, ${d.background});` +
    `--rail-active:color-mix(in oklch, ${d.card} 80%, white);` +
    `--rail-active-foreground:${d.foreground};` +
    `--rail-border:${d.border};` +
    `--rail-accent:${d.primary};`
  );
}

export function paletteToCss(p: ThemePalette, mode: "light" | "dark" = "light"): string {
  const out: string[] = [];
  (Object.keys(VAR) as (keyof ThemePalette)[]).forEach((k) => {
    const v = p[k];
    if (typeof v === "string" && v) out.push(`${VAR[k]}:${v};`);
  });

  const popover = p.popover ?? p.card;
  const popoverFg = p.popoverForeground ?? p.cardForeground;
  out.push(`--popover:${popover};`);
  out.push(`--popover-foreground:${popoverFg};`);
  out.push(`--input-background:${p.inputBackground ?? p.card};`);

  // Keep the surrounding surfaces coherent with the theme's card / border.
  out.push(`--sidebar:${p.card};`);
  out.push(`--sidebar-foreground:${p.cardForeground};`);
  out.push(`--sidebar-border:${p.border};`);
  out.push(`--sidebar-accent:${p.muted};`);
  out.push(`--sidebar-accent-foreground:${p.accentForeground};`);
  out.push(`--sidebar-primary:${p.primary};`);
  out.push(`--sidebar-primary-foreground:${p.primaryForeground};`);
  out.push(`--sidebar-ring:${p.ring};`);
  out.push(`--table-header:${p.muted};`);

  // Focus / active / live-data glow hue (aesthetic.css derives every glow
  // token from this single colour).
  out.push(`--glow-accent-color:${p.ring};`);

  // Primary tint ramp + chart palette.
  (mode === "dark" ? DARK_RAMP : LIGHT_RAMP).forEach(([k, v]) => out.push(`${k}:${v};`));
  CHART_SEQ.forEach(([k, v]) => out.push(`${k}:${v};`));
  out.push(chartVars(p));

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
    id: "catppuccin",
    name: "Catppuccin",
    blurb: "Soft pastels. Latte and Mocha.",
    light: {
      background: "#eff1f5", foreground: "#4c4f69", card: "#ffffff", cardForeground: "#4c4f69",
      popover: "#e6e9ef",
      primary: "#8839ef", primaryForeground: "#ffffff", secondary: "#e6e9ef", secondaryForeground: "#4c4f69",
      muted: "#dce0e8", mutedForeground: "#6c6f85", accent: "#dce0e8", accentForeground: "#4c4f69",
      destructive: "#d20f39", destructiveForeground: "#ffffff",
      border: "#bcc0cc", input: "#bcc0cc", inputBackground: "#ffffff", ring: "#8839ef",
      chart: ["#8839ef", "#1e66f5", "#179299", "#40a02b", "#fe640b", "#d20f39"],
    },
    dark: {
      background: "#1e1e2e", foreground: "#cdd6f4", card: "#313244", cardForeground: "#cdd6f4",
      popover: "#292c3c",
      primary: "#cba6f7", primaryForeground: "#1e1e2e", secondary: "#313244", secondaryForeground: "#cdd6f4",
      muted: "#45475a", mutedForeground: "#a6adc8", accent: "#45475a", accentForeground: "#cdd6f4",
      destructive: "#f38ba8", destructiveForeground: "#1e1e2e",
      border: "#45475a", input: "#45475a", inputBackground: "#313244", ring: "#cba6f7",
      chart: ["#cba6f7", "#89b4fa", "#94e2d5", "#a6e3a1", "#fab387", "#f38ba8"],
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
      chart: ["#5e81ac", "#81a1c1", "#88c0d0", "#a3be8c", "#ebcb8b", "#b48ead"],
    },
    dark: {
      background: "#2e3440", foreground: "#eceff4", card: "#3b4252", cardForeground: "#eceff4",
      primary: "#88c0d0", primaryForeground: "#2e3440", secondary: "#434c5e", secondaryForeground: "#eceff4",
      muted: "#434c5e", mutedForeground: "#d8dee9", accent: "#5e81ac", accentForeground: "#eceff4",
      destructive: "#bf616a", destructiveForeground: "#2e3440",
      border: "#4c566a", input: "#434c5e", inputBackground: "#3b4252", ring: "#88c0d0",
      chart: ["#88c0d0", "#81a1c1", "#8fbcbb", "#a3be8c", "#ebcb8b", "#b48ead"],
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
      chart: ["#907aa9", "#286983", "#56949f", "#d7827e", "#ea9d34", "#b4637a"],
    },
    dark: {
      background: "#191724", foreground: "#e0def4", card: "#1f1d2e", cardForeground: "#e0def4",
      popover: "#26233a",
      primary: "#c4a7e7", primaryForeground: "#191724", secondary: "#26233a", secondaryForeground: "#e0def4",
      muted: "#26233a", mutedForeground: "#908caa", accent: "#31748f", accentForeground: "#e0def4",
      destructive: "#eb6f92", destructiveForeground: "#191724",
      border: "#403d52", input: "#26233a", inputBackground: "#1f1d2e", ring: "#c4a7e7",
      chart: ["#c4a7e7", "#31748f", "#9ccfd8", "#ebbcba", "#f6c177", "#eb6f92"],
    },
  },
  {
    id: "tokyo-night",
    name: "Tokyo Night",
    blurb: "Neon on deep indigo. Day and Night.",
    light: {
      background: "#e1e2e7", foreground: "#2c3043", card: "#ffffff", cardForeground: "#2c3043",
      primary: "#2e7de9", primaryForeground: "#ffffff", secondary: "#d6d8e0", secondaryForeground: "#2c3043",
      muted: "#c9cdda", mutedForeground: "#6a6f8c", accent: "#d6d8e0", accentForeground: "#2c3043",
      destructive: "#f52a65", destructiveForeground: "#ffffff",
      border: "#b8bcca", input: "#b8bcca", inputBackground: "#ffffff", ring: "#2e7de9",
      chart: ["#2e7de9", "#9854f1", "#007197", "#587539", "#b15c00", "#f52a65"],
    },
    dark: {
      background: "#1a1b26", foreground: "#c0caf5", card: "#24283b", cardForeground: "#c0caf5",
      primary: "#7aa2f7", primaryForeground: "#1a1b26", secondary: "#292e42", secondaryForeground: "#c0caf5",
      muted: "#292e42", mutedForeground: "#a9b1d6", accent: "#33467c", accentForeground: "#c0caf5",
      destructive: "#f7768e", destructiveForeground: "#1a1b26",
      border: "#3b4261", input: "#3b4261", inputBackground: "#24283b", ring: "#7aa2f7",
      chart: ["#7aa2f7", "#bb9af7", "#7dcfff", "#9ece6a", "#ff9e64", "#f7768e"],
    },
  },
  {
    id: "gruvbox",
    name: "Gruvbox",
    blurb: "Warm retro earth tones. Light and dark.",
    light: {
      background: "#fbf1c7", foreground: "#3c3836", card: "#f9f5d7", cardForeground: "#3c3836",
      primary: "#af3a03", primaryForeground: "#fbf1c7", secondary: "#ebdbb2", secondaryForeground: "#3c3836",
      muted: "#ebdbb2", mutedForeground: "#7c6f64", accent: "#d5c4a1", accentForeground: "#3c3836",
      destructive: "#9d0006", destructiveForeground: "#fbf1c7",
      border: "#d5c4a1", input: "#d5c4a1", inputBackground: "#f9f5d7", ring: "#af3a03",
      chart: ["#af3a03", "#076678", "#427b58", "#79740e", "#b57614", "#8f3f71"],
    },
    dark: {
      background: "#282828", foreground: "#ebdbb2", card: "#32302f", cardForeground: "#ebdbb2",
      primary: "#fe8019", primaryForeground: "#282828", secondary: "#3c3836", secondaryForeground: "#ebdbb2",
      muted: "#3c3836", mutedForeground: "#a89984", accent: "#504945", accentForeground: "#ebdbb2",
      destructive: "#fb4934", destructiveForeground: "#282828",
      border: "#504945", input: "#504945", inputBackground: "#32302f", ring: "#fe8019",
      chart: ["#fe8019", "#83a598", "#8ec07c", "#b8bb26", "#fabd2f", "#d3869b"],
    },
  },
  {
    id: "dracula",
    name: "Dracula",
    blurb: "Vivid purples on charcoal. Alucard and Dracula.",
    light: {
      background: "#f8f8f5", foreground: "#1f1f1f", card: "#ffffff", cardForeground: "#1f1f1f",
      primary: "#644ac9", primaryForeground: "#ffffff", secondary: "#eeeee6", secondaryForeground: "#1f1f1f",
      muted: "#e4e4dd", mutedForeground: "#56544b", accent: "#e4e4dd", accentForeground: "#1f1f1f",
      destructive: "#cb3a2a", destructiveForeground: "#ffffff",
      border: "#d4d4cc", input: "#d4d4cc", inputBackground: "#ffffff", ring: "#644ac9",
      chart: ["#644ac9", "#036a96", "#14710a", "#846e15", "#a34d14", "#a3144d"],
    },
    dark: {
      background: "#282a36", foreground: "#f8f8f2", card: "#343746", cardForeground: "#f8f8f2",
      primary: "#bd93f9", primaryForeground: "#282a36", secondary: "#44475a", secondaryForeground: "#f8f8f2",
      muted: "#44475a", mutedForeground: "#9aa4c8", accent: "#44475a", accentForeground: "#f8f8f2",
      destructive: "#ff5555", destructiveForeground: "#282a36",
      border: "#4d5066", input: "#4d5066", inputBackground: "#343746", ring: "#bd93f9",
      chart: ["#bd93f9", "#8be9fd", "#50fa7b", "#f1fa8c", "#ffb86c", "#ff79c6"],
    },
  },
  {
    id: "solarized",
    name: "Solarized",
    blurb: "Precision low-glare palette. Light and dark.",
    light: {
      background: "#fdf6e3", foreground: "#586e75", card: "#fffbf0", cardForeground: "#586e75",
      primary: "#268bd2", primaryForeground: "#ffffff", secondary: "#eee8d5", secondaryForeground: "#586e75",
      muted: "#eee8d5", mutedForeground: "#657b83", accent: "#e6dfc8", accentForeground: "#586e75",
      destructive: "#dc322f", destructiveForeground: "#ffffff",
      border: "#ddd6c1", input: "#ddd6c1", inputBackground: "#fffbf0", ring: "#268bd2",
      chart: ["#268bd2", "#6c71c4", "#2aa198", "#859900", "#b58900", "#dc322f"],
    },
    dark: {
      background: "#002b36", foreground: "#93a1a1", card: "#073642", cardForeground: "#93a1a1",
      primary: "#268bd2", primaryForeground: "#ffffff", secondary: "#073642", secondaryForeground: "#93a1a1",
      muted: "#0a3f4c", mutedForeground: "#839496", accent: "#0a3f4c", accentForeground: "#93a1a1",
      destructive: "#dc322f", destructiveForeground: "#fdf6e3",
      border: "#14505c", input: "#14505c", inputBackground: "#073642", ring: "#268bd2",
      chart: ["#268bd2", "#6c71c4", "#2aa198", "#859900", "#b58900", "#cb4b16"],
    },
  },
  {
    id: "everforest",
    name: "Everforest",
    blurb: "Soft green forest palette. Light and dark.",
    light: {
      background: "#fdf6e3", foreground: "#5c6a72", card: "#f4f0d9", cardForeground: "#5c6a72",
      primary: "#8da101", primaryForeground: "#fdf6e3", secondary: "#efebd4", secondaryForeground: "#5c6a72",
      muted: "#e6e2cc", mutedForeground: "#829181", accent: "#e6e2cc", accentForeground: "#5c6a72",
      destructive: "#f85552", destructiveForeground: "#fdf6e3",
      border: "#ddd8be", input: "#ddd8be", inputBackground: "#f4f0d9", ring: "#8da101",
      chart: ["#8da101", "#3a94c5", "#35a77c", "#dfa000", "#f57d26", "#df69ba"],
    },
    dark: {
      background: "#2d353b", foreground: "#d3c6aa", card: "#343f44", cardForeground: "#d3c6aa",
      primary: "#a7c080", primaryForeground: "#2d353b", secondary: "#3d484d", secondaryForeground: "#d3c6aa",
      muted: "#3d484d", mutedForeground: "#a6b0a6", accent: "#475258", accentForeground: "#d3c6aa",
      destructive: "#e67e80", destructiveForeground: "#2d353b",
      border: "#475258", input: "#475258", inputBackground: "#343f44", ring: "#a7c080",
      chart: ["#a7c080", "#7fbbb3", "#83c092", "#dbbc7f", "#e69875", "#d699b6"],
    },
  },
  {
    id: "kanagawa",
    name: "Kanagawa",
    blurb: "Inky blues off the Great Wave. Lotus and Wave.",
    light: {
      background: "#f2ecbc", foreground: "#545464", card: "#faf5df", cardForeground: "#545464",
      primary: "#4d699b", primaryForeground: "#f2ecbc", secondary: "#e5ddb0", secondaryForeground: "#545464",
      muted: "#e5ddb0", mutedForeground: "#716e61", accent: "#e7dba0", accentForeground: "#545464",
      destructive: "#c84053", destructiveForeground: "#f2ecbc",
      border: "#dcd3a0", input: "#dcd3a0", inputBackground: "#faf5df", ring: "#4d699b",
      chart: ["#4d699b", "#624c83", "#597b75", "#6f894e", "#77713f", "#b35b79"],
    },
    dark: {
      background: "#1f1f28", foreground: "#dcd7ba", card: "#2a2a37", cardForeground: "#dcd7ba",
      primary: "#7e9cd8", primaryForeground: "#1f1f28", secondary: "#2a2a37", secondaryForeground: "#dcd7ba",
      muted: "#363646", mutedForeground: "#a5a08a", accent: "#363646", accentForeground: "#dcd7ba",
      destructive: "#e46876", destructiveForeground: "#1f1f28",
      border: "#3c3c4d", input: "#3c3c4d", inputBackground: "#2a2a37", ring: "#7e9cd8",
      chart: ["#7e9cd8", "#957fb8", "#7aa89f", "#98bb6c", "#e6c384", "#d27e99"],
    },
  },
  {
    id: "ayu",
    name: "Ayu",
    blurb: "Bright amber accent on ink. Light and dark.",
    light: {
      background: "#fafafa", foreground: "#5c6166", card: "#ffffff", cardForeground: "#5c6166",
      primary: "#fa8d3e", primaryForeground: "#ffffff", secondary: "#f0f0f0", secondaryForeground: "#5c6166",
      muted: "#ececec", mutedForeground: "#787b80", accent: "#ececec", accentForeground: "#5c6166",
      destructive: "#e65050", destructiveForeground: "#ffffff",
      border: "#e0e0e0", input: "#e0e0e0", inputBackground: "#ffffff", ring: "#fa8d3e",
      chart: ["#fa8d3e", "#399ee6", "#4cbf99", "#86b300", "#f2ae49", "#a37acc"],
    },
    dark: {
      background: "#0d1017", foreground: "#bfbdb6", card: "#131721", cardForeground: "#bfbdb6",
      primary: "#e6b450", primaryForeground: "#0d1017", secondary: "#1c212b", secondaryForeground: "#bfbdb6",
      muted: "#1c212b", mutedForeground: "#8a9199", accent: "#232834", accentForeground: "#bfbdb6",
      destructive: "#d95757", destructiveForeground: "#0d1017",
      border: "#2a303c", input: "#2a303c", inputBackground: "#131721", ring: "#e6b450",
      chart: ["#e6b450", "#59c2ff", "#95e6cb", "#aad94c", "#ffb454", "#d2a6ff"],
    },
  },
  {
    id: "github",
    name: "GitHub",
    blurb: "The GitHub interface palette. Light and dark.",
    light: {
      background: "#f6f8fa", foreground: "#1f2328", card: "#ffffff", cardForeground: "#1f2328",
      primary: "#0969da", primaryForeground: "#ffffff", secondary: "#eaeef2", secondaryForeground: "#1f2328",
      muted: "#f0f2f5", mutedForeground: "#656d76", accent: "#eaeef2", accentForeground: "#1f2328",
      destructive: "#cf222e", destructiveForeground: "#ffffff",
      border: "#d0d7de", input: "#d0d7de", inputBackground: "#ffffff", ring: "#0969da",
      chart: ["#0969da", "#8250df", "#1a7f37", "#9a6700", "#cf222e", "#bf3989"],
    },
    dark: {
      background: "#0d1117", foreground: "#e6edf3", card: "#161b22", cardForeground: "#e6edf3",
      primary: "#2f81f7", primaryForeground: "#ffffff", secondary: "#21262d", secondaryForeground: "#e6edf3",
      muted: "#21262d", mutedForeground: "#7d8590", accent: "#21262d", accentForeground: "#e6edf3",
      destructive: "#f85149", destructiveForeground: "#0d1117",
      border: "#30363d", input: "#30363d", inputBackground: "#161b22", ring: "#2f81f7",
      chart: ["#2f81f7", "#a371f7", "#3fb950", "#d29922", "#f85149", "#db61a2"],
    },
  },
  {
    id: "atom-one",
    name: "Atom One",
    blurb: "The classic Atom editor scheme. Light and dark.",
    light: {
      background: "#fafafa", foreground: "#383a42", card: "#ffffff", cardForeground: "#383a42",
      primary: "#4078f2", primaryForeground: "#ffffff", secondary: "#f0f0f1", secondaryForeground: "#383a42",
      muted: "#ebebec", mutedForeground: "#696c77", accent: "#ebebec", accentForeground: "#383a42",
      destructive: "#e45649", destructiveForeground: "#ffffff",
      border: "#dcdcdd", input: "#dcdcdd", inputBackground: "#ffffff", ring: "#4078f2",
      chart: ["#4078f2", "#a626a4", "#0184bc", "#50a14f", "#c18401", "#e45649"],
    },
    dark: {
      background: "#282c34", foreground: "#abb2bf", card: "#2f343e", cardForeground: "#abb2bf",
      primary: "#61afef", primaryForeground: "#282c34", secondary: "#353b45", secondaryForeground: "#abb2bf",
      muted: "#353b45", mutedForeground: "#8b92a3", accent: "#3e4451", accentForeground: "#abb2bf",
      destructive: "#e06c75", destructiveForeground: "#282c34",
      border: "#3e4451", input: "#3e4451", inputBackground: "#2f343e", ring: "#61afef",
      chart: ["#61afef", "#c678dd", "#56b6c2", "#98c379", "#e5c07b", "#e06c75"],
    },
  },
];

const STORAGE_KEY = "global-erp.theme.id";
const CUSTOM_KEY = "global-erp.theme.custom";
const STYLE_EL_ID = "global-erp-theme-vars";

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
  if (typeof window !== "undefined") window.dispatchEvent(new Event("global-erp:themes-changed"));
  return theme.id;
}

export function removeCustomTheme(id: string): void {
  saveCustomThemes(getCustomThemes().filter((t) => t.id !== id));
  if (typeof window !== "undefined") window.dispatchEvent(new Event("global-erp:themes-changed"));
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
  // The rail derives from the dark palette in BOTH modes; emit it in each
  // block so it beats theme.css's own `:root` / `.dark` rail defaults.
  const rail = railToCss(theme.dark);
  el.textContent =
    `:root{${rail}${paletteToCss(theme.light, "light")}}` +
    `:root.dark{${rail}${paletteToCss(theme.dark, "dark")}}`;
}

/** Call once at startup so a saved non-default theme is live before paint. */
export function applySavedTheme(): void {
  applyTheme(themeById(getSavedThemeId()));
}

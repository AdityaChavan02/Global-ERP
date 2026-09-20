import { BUILTIN_THEMES, ThemePalette } from "./themes";

/** shadcn / tweakcn token name -> our palette key (colour keys only). */
const TOKEN_MAP: Record<string, Exclude<keyof ThemePalette, "chart">> = {
  "--background": "background",
  "--foreground": "foreground",
  "--card": "card",
  "--card-foreground": "cardForeground",
  "--popover": "popover",
  "--popover-foreground": "popoverForeground",
  "--primary": "primary",
  "--primary-foreground": "primaryForeground",
  "--secondary": "secondary",
  "--secondary-foreground": "secondaryForeground",
  "--muted": "muted",
  "--muted-foreground": "mutedForeground",
  "--accent": "accent",
  "--accent-foreground": "accentForeground",
  "--destructive": "destructive",
  "--destructive-foreground": "destructiveForeground",
  "--border": "border",
  "--input": "input",
  "--ring": "ring",
};

const GLOBAL_ERP = BUILTIN_THEMES[0];

/** A bare `H S% L%` triple (older shadcn) -> `hsl(...)`. Anything already a
 *  function / hex / named colour is passed through untouched. */
function normalizeValue(raw: string): string {
  const v = raw.trim().replace(/;$/, "");
  if (/^-?[\d.]+\s+-?[\d.]+%\s+-?[\d.]+%$/.test(v)) return `hsl(${v})`;
  return v;
}

function parseBlock(body: string): Partial<ThemePalette> {
  const out: Partial<ThemePalette> = {};
  const re = /(--[a-z-]+)\s*:\s*([^;]+);/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    const key = TOKEN_MAP[m[1].toLowerCase()];
    if (key) out[key] = normalizeValue(m[2]);
  }
  // --chart-1..6 -> the categorical `chart` array (contiguous from 1).
  const chart: string[] = [];
  for (let i = 1; i <= 6; i += 1) {
    const cm = body.match(new RegExp(`--chart-${i}\\s*:\\s*([^;]+);`, "i"));
    if (!cm) break;
    chart.push(normalizeValue(cm[1]));
  }
  if (chart.length > 0) out.chart = chart;
  return out;
}

function fill(partial: Partial<ThemePalette>, base: ThemePalette): ThemePalette {
  const p = { ...base, ...partial };
  // shadcn has no separate input-background; fall back to the card surface.
  if (!partial.inputBackground) p.inputBackground = partial.card ?? base.inputBackground;
  return p;
}

export interface ParsedTheme {
  light: ThemePalette;
  dark: ThemePalette;
  matched: number;
}

/**
 * Parse a pasted CSS-variables block (a tweakcn / shadcn export, or any
 * `:root { --token: value }` + `.dark { ... }` pair) into a complete theme.
 * Missing tokens are filled from Global-ERP so the result is always renderable.
 * Returns null if nothing recognisable was found.
 */
export function parseThemeCss(css: string): ParsedTheme | null {
  const rootMatch = css.match(/:root\s*\{([^}]*)\}/i);
  const darkMatch = css.match(/(?:\.dark|\[data-theme=["']?dark["']?\]|:root\.dark)\s*\{([^}]*)\}/i);

  // No selectors at all: treat the whole paste as one block, use it for both.
  const rootBody = rootMatch ? rootMatch[1] : (darkMatch ? "" : css);
  const lightPartial = parseBlock(rootBody);
  const darkPartial = darkMatch ? parseBlock(darkMatch[1]) : lightPartial;

  const matched = new Set([...Object.keys(lightPartial), ...Object.keys(darkPartial)]).size;
  if (matched === 0) return null;

  return {
    light: fill(lightPartial, GLOBAL_ERP.light),
    dark: fill(Object.keys(darkPartial).length ? darkPartial : lightPartial, GLOBAL_ERP.dark),
    matched,
  };
}

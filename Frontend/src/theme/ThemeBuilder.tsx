import { useState } from "react";

import { AppTheme, BUILTIN_THEMES, ThemePalette, allThemes } from "./themes";

/** The tokens exposed as colour pickers; the rest are derived on save. */
const FIELDS: { key: keyof ThemePalette; label: string }[] = [
  { key: "background", label: "Background" },
  { key: "foreground", label: "Text" },
  { key: "card", label: "Card" },
  { key: "primary", label: "Primary" },
  { key: "primaryForeground", label: "On primary" },
  { key: "accent", label: "Accent" },
  { key: "accentForeground", label: "On accent" },
  { key: "muted", label: "Muted" },
  { key: "mutedForeground", label: "Muted text" },
  { key: "border", label: "Border" },
  { key: "ring", label: "Focus ring" },
];

/** `<input type=color>` needs a `#rrggbb`; pass through what already is one,
 *  otherwise a neutral placeholder so the picker still opens. */
const toHex = (v: string | undefined) => (v && /^#[0-9a-f]{6}$/i.test(v) ? v : "#808080");

function derive(p: Record<string, string>): ThemePalette {
  return {
    background: p.background,
    foreground: p.foreground,
    card: p.card,
    cardForeground: p.foreground,
    primary: p.primary,
    primaryForeground: p.primaryForeground,
    secondary: p.muted,
    secondaryForeground: p.foreground,
    muted: p.muted,
    mutedForeground: p.mutedForeground,
    accent: p.accent,
    accentForeground: p.accentForeground,
    border: p.border,
    input: p.border,
    inputBackground: p.card,
    ring: p.ring,
  };
}

function seed(palette: ThemePalette): Record<string, string> {
  const out: Record<string, string> = {};
  FIELDS.forEach(({ key }) => { out[key] = toHex(palette[key] as string); });
  return out;
}

function Column({
  title,
  values,
  onChange,
}: {
  title: string;
  values: Record<string, string>;
  onChange: (key: string, v: string) => void;
}) {
  return (
    <div className="min-w-0 flex-1">
      <div className="mb-2 text-overline text-muted-foreground">{title}</div>
      <div className="space-y-1.5">
        {FIELDS.map(({ key, label }) => (
          <label key={key} className="flex items-center gap-2">
            <input
              type="color"
              value={values[key]}
              onChange={(e) => onChange(key, e.target.value)}
              className="h-7 w-7 shrink-0 cursor-pointer rounded border border-border bg-transparent"
            />
            <span className="flex-1 truncate text-caption text-foreground">{label}</span>
            <input
              value={values[key]}
              onChange={(e) => onChange(key, e.target.value)}
              className="w-24 rounded-field border border-border bg-input-background px-1.5 py-0.5 font-mono text-caption outline-none focus:border-primary"
            />
          </label>
        ))}
      </div>
    </div>
  );
}

/** The colour-picker "Create your own" builder shown as a tab in the
 *  Add-a-theme dialog. Calls back with a finished theme; the parent saves. */
export function ThemeBuilder({ onCreate }: { onCreate: (theme: Omit<AppTheme, "id">) => void }) {
  const [baseId, setBaseId] = useState(BUILTIN_THEMES[0].id);
  const base = allThemes().find((t) => t.id === baseId) ?? BUILTIN_THEMES[0];

  const [name, setName] = useState("");
  const [light, setLight] = useState<Record<string, string>>(() => seed(base.light));
  const [dark, setDark] = useState<Record<string, string>>(() => seed(base.dark));

  const reseed = (id: string) => {
    setBaseId(id);
    const t = allThemes().find((x) => x.id === id) ?? BUILTIN_THEMES[0];
    setLight(seed(t.light));
    setDark(seed(t.dark));
  };

  const create = () => {
    onCreate({
      name: name.trim() || "My theme",
      blurb: "Custom - built from colours",
      light: derive(light),
      dark: derive(dark),
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Theme name"
          className="h-9 flex-1 rounded-field border border-border bg-input-background px-3 text-body outline-none focus:border-primary"
        />
        <select
          value={baseId}
          onChange={(e) => reseed(e.target.value)}
          className="h-9 rounded-field border border-border bg-input-background px-2 text-caption outline-none"
        >
          {allThemes().map((t) => (
            <option key={t.id} value={t.id}>Start from {t.name}</option>
          ))}
        </select>
      </div>

      <div className="flex gap-5 overflow-y-auto pr-1" style={{ maxHeight: "50vh" }}>
        <Column title="Light" values={light} onChange={(k, v) => setLight((p) => ({ ...p, [k]: v }))} />
        <Column title="Dark" values={dark} onChange={(k, v) => setDark((p) => ({ ...p, [k]: v }))} />
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={create}
          className="h-9 rounded-field bg-primary px-4 text-label font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Create theme
        </button>
      </div>
    </div>
  );
}

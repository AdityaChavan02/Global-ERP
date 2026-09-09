import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

import {
  AppTheme,
  ThemePalette,
  allThemes,
  applyTheme,
  getSavedThemeId,
  persistThemeId,
  themeById,
} from "./themes";
import { useTheme } from "./use-theme";
import { getCurrentUser } from "../app/utils/auth";
import { updatePersonalization } from "../app/services/userApi";

/** The strip of colours shown on a gallery card, in the mode being previewed. */
function Swatch({ palette }: { palette: ThemePalette }) {
  const blocks: string[] = [
    palette.background,
    palette.card,
    palette.primary,
    palette.accent,
    palette.muted,
    palette.border,
  ];
  return (
    <div className="flex h-10 overflow-hidden rounded-md border border-border">
      {blocks.map((c, i) => (
        <span key={i} className="flex-1" style={{ background: c }} />
      ))}
    </div>
  );
}

export function ThemeGallery() {
  const { theme: mode } = useTheme();
  const resolvedMode: "light" | "dark" =
    mode === "dark"
      ? "dark"
      : mode === "light"
        ? "light"
        : typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";

  const [themes, setThemes] = useState<AppTheme[]>(() => allThemes());
  const [saved, setSaved] = useState<string>(() => getSavedThemeId());
  const [candidate, setCandidate] = useState<string>(saved);
  const [live, setLive] = useState<string>(saved);

  // Mirror live / saved for the leave-without-saving revert.
  const liveRef = useRef(live);
  const savedRef = useRef(saved);
  useEffect(() => {
    liveRef.current = live;
    savedRef.current = saved;
  });
  useEffect(() => {
    return () => {
      if (liveRef.current !== savedRef.current) applyTheme(themeById(savedRef.current));
    };
  }, []);

  const dirty = live !== saved;
  const canApply = candidate !== live;

  const apply = () => {
    applyTheme(themeById(candidate));
    setLive(candidate);
  };
  const save = () => {
    persistThemeId(live);
    setSaved(live);
    const uid = getCurrentUser()?.id;
    if (uid) {
      updatePersonalization(uid, { ui_theme: live }).catch(() => {
        /* saved locally regardless; account sync will retry next save */
      });
    }
  };
  const revert = () => {
    applyTheme(themeById(saved));
    setLive(saved);
    setCandidate(saved);
  };

  // Let "Create / Upload a theme" (added later) refresh this list.
  useEffect(() => {
    const onChange = () => setThemes(allThemes());
    window.addEventListener("globalerp:themes-changed", onChange);
    return () => window.removeEventListener("globalerp:themes-changed", onChange);
  }, []);

  return (
    <div className="space-y-4 pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <div className="text-body font-medium text-foreground">Theme</div>
          <div className="text-caption text-muted-foreground mt-0.5">
            Pick a palette, hit Apply to see it on the real UI, then Save to keep it.
            Previewing {resolvedMode} mode.
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {themes.map((t) => {
          const selected = t.id === candidate;
          const isLive = t.id === live;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setCandidate(t.id)}
              className={`rounded-card border p-3 text-left transition-colors ${
                selected ? "border-primary ring-1 ring-primary" : "border-border hover:border-primary/40"
              }`}
            >
              <Swatch palette={resolvedMode === "dark" ? t.dark : t.light} />
              <div className="mt-2 flex items-center gap-1.5">
                <span className="text-label font-semibold text-foreground">{t.name}</span>
                {t.custom && <span className="rounded bg-muted px-1.5 py-0.5 text-caption text-muted-foreground">Custom</span>}
                {isLive && <Check className="ml-auto h-3.5 w-3.5 text-primary" />}
              </div>
              <div className="mt-0.5 text-caption text-muted-foreground">{t.blurb}</div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <button
          type="button"
          onClick={apply}
          disabled={!canApply}
          className="h-9 rounded-field bg-primary px-4 text-label font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-40"
        >
          Apply theme
        </button>
        <button
          type="button"
          onClick={save}
          disabled={!dirty}
          className="h-9 rounded-field border border-border px-4 text-label font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-40"
        >
          Save
        </button>
        {dirty && (
          <button
            type="button"
            onClick={revert}
            className="h-9 rounded-field px-3 text-label text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            Revert
          </button>
        )}
        <span className="text-caption text-muted-foreground">
          {dirty
            ? `Previewing ${themeById(live).name} - not saved`
            : `Saved theme: ${themeById(saved).name}`}
        </span>
      </div>
    </div>
  );
}

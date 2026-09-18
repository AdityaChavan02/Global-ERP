import { useEffect, useRef, useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";

import {
  AppTheme,
  ThemePalette,
  allThemes,
  applyTheme,
  getSavedThemeId,
  persistThemeId,
  removeCustomTheme,
  slugifyThemeId,
  themeById,
  upsertCustomTheme,
} from "./themes";
import { parseThemeCss } from "./parseThemeCss";
import { ThemeBuilder } from "./ThemeBuilder";
import { useTheme } from "./use-theme";
import { getCurrentUser } from "../app/utils/auth";
import { updatePersonalization } from "../app/services/userApi";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../app/components/ui/dialog";
import { notify } from "../app/components/ui/notify";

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

  useEffect(() => {
    const onChange = () => setThemes(allThemes());
    window.addEventListener("global-erp:themes-changed", onChange);
    return () => window.removeEventListener("global-erp:themes-changed", onChange);
  }, []);

  // ── Add a theme (paste CSS / build from colours) ──
  const [importOpen, setImportOpen] = useState(false);
  const [addTab, setAddTab] = useState<"paste" | "build">("paste");
  const [importName, setImportName] = useState("");
  const [importCss, setImportCss] = useState("");

  const addTheme = (theme: Omit<AppTheme, "id">) => {
    const id = slugifyThemeId(theme.name);
    upsertCustomTheme({ ...theme, id });
    setCandidate(id);
    setImportOpen(false);
    setImportName("");
    setImportCss("");
    notify.success(`Added "${theme.name}". Hit Apply to preview it.`);
  };

  const doImport = () => {
    const parsed = parseThemeCss(importCss);
    if (!parsed) {
      notify.error("No recognisable CSS variables in that block.");
      return;
    }
    addTheme({
      name: importName.trim() || "Imported theme",
      blurb: `Imported - ${parsed.matched} tokens`,
      light: parsed.light,
      dark: parsed.dark,
    });
  };

  const deleteCustom = (id: string) => {
    if (live === id || saved === id) {
      applyTheme(themeById("globalerp"));
      setLive("globalerp");
      if (saved === id) { persistThemeId("globalerp"); setSaved("globalerp"); }
    }
    if (candidate === id) setCandidate("globalerp");
    removeCustomTheme(id);
  };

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
        <button
          type="button"
          onClick={() => setImportOpen(true)}
          className="inline-flex h-8 items-center gap-1 rounded-field border border-border px-2.5 text-caption font-medium text-foreground transition-colors hover:bg-muted"
        >
          <Plus className="h-3.5 w-3.5" /> Add a theme
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {themes.map((t) => {
          const selected = t.id === candidate;
          const isLive = t.id === live;
          return (
            <div
              key={t.id}
              role="button"
              tabIndex={0}
              onClick={() => setCandidate(t.id)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setCandidate(t.id)}
              className={`cursor-pointer rounded-card border p-3 text-left transition-colors ${
                selected ? "border-primary ring-1 ring-primary" : "border-border hover:border-primary/40"
              }`}
            >
              <Swatch palette={resolvedMode === "dark" ? t.dark : t.light} />
              <div className="mt-2 flex items-center gap-1.5">
                <span className="text-label font-semibold text-foreground">{t.name}</span>
                {t.custom && <span className="rounded bg-muted px-1.5 py-0.5 text-caption text-muted-foreground">Custom</span>}
                {isLive && <Check className="ml-auto h-3.5 w-3.5 text-primary" />}
                {t.custom && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); deleteCustom(t.id); }}
                    className={`rounded-field p-1 text-muted-foreground hover:bg-crit-soft hover:text-crit ${isLive ? "" : "ml-auto"}`}
                    aria-label={`Delete ${t.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="mt-0.5 text-caption text-muted-foreground">{t.blurb}</div>
            </div>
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

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Add a theme</DialogTitle>
          </DialogHeader>
          <div className="mb-3 flex gap-1 border-b border-border">
            {(["paste", "build"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setAddTab(t)}
                className={`-mb-px border-b-2 px-3 py-1.5 text-label transition-colors ${
                  addTab === t ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {t === "paste" ? "Paste CSS" : "Build from colours"}
              </button>
            ))}
          </div>

          {addTab === "paste" ? (
            <div className="space-y-3">
              <p className="text-caption text-muted-foreground">
                Paste a CSS-variables block - a <span className="font-medium text-foreground">tweakcn.com</span> export,
                or any <code>:root {"{ --token: value }"}</code> plus <code>.dark {"{ ... }"}</code> pair.
                Unrecognised tokens are ignored; missing ones fall back to Global-ERP.
              </p>
              <input
                value={importName}
                onChange={(e) => setImportName(e.target.value)}
                placeholder="Theme name"
                className="h-9 w-full rounded-field border border-border bg-input-background px-3 text-body outline-none focus:border-primary"
              />
              <textarea
                value={importCss}
                onChange={(e) => setImportCss(e.target.value)}
                placeholder={":root {\n  --background: oklch(1 0 0);\n  --foreground: oklch(0.2 0 0);\n  ...\n}\n.dark {\n  ...\n}"}
                rows={10}
                className="w-full rounded-field border border-border bg-input-background p-3 font-mono text-caption outline-none focus:border-primary"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="h-9 rounded-field px-3 text-label text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={doImport}
                  disabled={!importCss.trim()}
                  className="h-9 rounded-field bg-primary px-4 text-label font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-40"
                >
                  Add theme
                </button>
              </div>
            </div>
          ) : (
            <ThemeBuilder onCreate={addTheme} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

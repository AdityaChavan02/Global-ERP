import type { ReactNode } from "react";
import { Search, X } from "lucide-react";
import { Input } from "../ui/input";

/** The list on the left; when something is open, a panel on the right and the list gives up that much room, with a gap between. */
export function SplitView({ panel, children }: { panel: ReactNode | null; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-6 lg:flex-row">
      <div className="min-w-0 w-full flex-1 space-y-4">{children}</div>
      {panel && <aside className="w-full shrink-0 rounded-xl border border-border bg-card lg:sticky lg:top-4 lg:max-h-[calc(100vh-7rem)] lg:w-[480px] lg:overflow-y-auto">{panel}</aside>}
    </div>
  );
}

export function PanelHeader({ title, sub, onClose }: { title: string; sub?: string; onClose: () => void }) {
  return (
    <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border bg-card px-5 py-4">
      <div className="min-w-0">
        <h2 className="truncate text-section font-semibold text-foreground">{title}</h2>
        {sub && <p className="truncate text-caption text-muted-foreground">{sub}</p>}
      </div>
      <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
    </div>
  );
}

/** Big numbers across the top. */
export function Tiles({ items }: { items: { label: string; value: string | number; hint?: string; tone?: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((t) => (
        <div key={t.label} className="rounded-xl border border-border bg-card p-4">
          <div className="text-caption font-medium text-muted-foreground">{t.label}</div>
          <div className={`mt-1.5 text-display font-semibold leading-none tabular ${t.tone ?? "text-foreground"}`}>{t.value}</div>
          {t.hint && <div className="mt-1.5 text-caption text-muted-foreground">{t.hint}</div>}
        </div>
      ))}
    </div>
  );
}

export type BarSelect = { id: string; label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] };

/** Search plus labelled drop-downs, full size. Each drop-down names itself so nothing hides behind an icon. */
export function Bar({ search, onSearch, placeholder, selects, onClear, children }: { search: string; onSearch: (v: string) => void; placeholder: string; selects: BarSelect[]; onClear?: () => void; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-3">
      <label className="relative block min-w-[260px] flex-1">
        <span className="sr-only">Search</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={(e) => onSearch(e.target.value)} placeholder={placeholder} className="h-11 pl-9 text-body" />
      </label>
      {selects.map((s) => (
        <label key={s.id} className="block">
          <span className="mb-1 block text-caption font-medium text-muted-foreground">{s.label}</span>
          <select value={s.value} onChange={(e) => s.onChange(e.target.value)} className="h-11 min-w-[170px] rounded-field border border-border bg-input-background px-3 text-body text-foreground">
            {s.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      ))}
      {onClear && <button type="button" onClick={onClear} className="h-11 px-2 text-label font-semibold text-primary">Clear</button>}
      {children}
    </div>
  );
}

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");

export function Who({ name, sub }: { name: string; sub?: string | null }) {
  return (
    <span className="flex items-center gap-3">
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-caption font-semibold text-primary">{initials(name)}</span>
      <span className="min-w-0">
        <span className="block truncate text-body font-medium text-foreground" translate="no">{name}</span>
        {sub && <span className="block truncate text-caption text-muted-foreground">{sub}</span>}
      </span>
    </span>
  );
}

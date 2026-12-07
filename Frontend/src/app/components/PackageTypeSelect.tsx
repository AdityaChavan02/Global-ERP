import React, { useState, useRef, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";

/* ─── Package type master data ──────────────────────────────────────────────── */
export interface PackageSpec {
  name:     string;
  category: string;
}

export const PACKAGE_TYPES: PackageSpec[] = [
  // ── Box ───────────────────────────────────────────────────────────────────
  { name: "Carton / Cardboard box",   category: "Box" },
  { name: "Wooden box",               category: "Box" },
  { name: "Steel / metal box",        category: "Box" },
  { name: "Plastic box / tote",       category: "Box" },
  // ── Crate ─────────────────────────────────────────────────────────────────
  { name: "Wooden crate",             category: "Crate" },
  { name: "Open wooden crate",        category: "Crate" },
  { name: "Wire mesh crate",          category: "Crate" },
  { name: "A-frame / stillage",       category: "Crate" },
  // ── Bag ───────────────────────────────────────────────────────────────────
  { name: "Woven polypropylene sack", category: "Bag" },
  { name: "Jute / burlap sack",       category: "Bag" },
  { name: "Paper sack (multi-wall)",  category: "Bag" },
  { name: "Vacuum / foil bag",        category: "Bag" },
  { name: "FIBC / Jumbo bag (Big Bag)", category: "Bag" },
  // ── Pallet ────────────────────────────────────────────────────────────────
  { name: "Wood pallet (EUR)",        category: "Pallet" },
  { name: "Wood pallet (Standard)",   category: "Pallet" },
  { name: "Plastic pallet",           category: "Pallet" },
  { name: "Slip sheet",               category: "Pallet" },
  { name: "Skid",                     category: "Pallet" },
  // ── Drum ──────────────────────────────────────────────────────────────────
  { name: "Steel drum",               category: "Drum" },
  { name: "Plastic (HDPE) drum",      category: "Drum" },
  { name: "Fibre drum",               category: "Drum" },
  { name: "Wooden barrel / cask",     category: "Drum" },
  // ── IBC ───────────────────────────────────────────────────────────────────
  { name: "IBC tote",                 category: "IBC" },
  { name: "Flexibag",                 category: "IBC" },
  { name: "Composite IBC",            category: "IBC" },
  // ── Roll ──────────────────────────────────────────────────────────────────
  { name: "Roll / reel",              category: "Roll" },
  { name: "Steel coil",               category: "Roll" },
  { name: "Tube / pipe bundle",       category: "Roll" },
  // ── Bulk ──────────────────────────────────────────────────────────────────
  { name: "Break bulk (loose pieces)", category: "Bulk" },
  { name: "Neo-bulk",                  category: "Bulk" },
  { name: "Dry bulk",                  category: "Bulk" },
  { name: "Liquid bulk",               category: "Bulk" },
  // ── Special ───────────────────────────────────────────────────────────────
  { name: "Isothermal / insulated box",     category: "Special" },
  { name: "Dangerous goods (DG) packaging", category: "Special" },
  { name: "Jerrican / canister",            category: "Special" },
  { name: "Cylinder / gas bottle",          category: "Special" },
  { name: "Hanging garment bag",            category: "Special" },
  { name: "Blister / clamshell pack",       category: "Special" },
];

/* ─── Category badge colours ────────────────────────────────────────────────── */
const BADGE: Record<string, string> = {
  "Box":     "bg-sky-100 text-sky-700 border-sky-200",
  "Crate":   "bg-amber-100 text-amber-700 border-amber-200",
  "Bag":     "bg-emerald-100 text-emerald-700 border-emerald-200",
  "Pallet":  "bg-orange-100 text-orange-700 border-orange-200",
  "Drum":    "bg-purple-100 text-purple-700 border-purple-200",
  "IBC":     "bg-indigo-100 text-indigo-700 border-indigo-200",
  "Roll":    "bg-teal-100 text-teal-700 border-teal-200",
  "Bulk":    "bg-secondary text-foreground border-border",
  "Special": "bg-rose-100 text-rose-700 border-rose-200",
};

/* ─── Group order ────────────────────────────────────────────────────────────── */
const CATEGORY_ORDER = ["Box", "Crate", "Bag", "Pallet", "Drum", "IBC", "Roll", "Bulk", "Special"];

interface PackageTypeSelectProps {
  value:      string;
  onChange:   (val: string) => void;
  disabled?:  boolean;
  className?: string;
}

export const PackageTypeSelect: React.FC<PackageTypeSelectProps> = ({
  value,
  onChange,
  disabled = false,
  className = "",
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, bottom: 0, width: 0 });

  const updateCoords = () => {
    if (ref.current) {
      const rect = ref.current.getBoundingClientRect();
      setCoords({
        top: rect.top,
        left: rect.left,
        bottom: rect.bottom,
        width: rect.width,
      });
    }
  };

  useEffect(() => {
    if (open) {
      updateCoords();
      window.addEventListener("resize", updateCoords);
      window.addEventListener("scroll", updateCoords, true);
    }
    return () => {
      window.removeEventListener("resize", updateCoords);
      window.removeEventListener("scroll", updateCoords, true);
    };
  }, [open]);

  /* Close on outside click */
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const insidePortal = target.closest(".package-type-portal-panel");
      if (ref.current && !ref.current.contains(target) && !insidePortal) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  /* Focus search when dropdown opens */
  useEffect(() => {
    if (open) {
      setSearch("");
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const selected = useMemo(() => {
    return PACKAGE_TYPES.find((p) => p.name === value);
  }, [value]);

  const filtered = useMemo(() => {
    if (!search.trim()) return PACKAGE_TYPES;
    const queryLower = search.toLowerCase();
    return PACKAGE_TYPES.filter(
      (p) =>
        p.name.toLowerCase().includes(queryLower) ||
        p.category.toLowerCase().includes(queryLower)
    );
  }, [search]);

  const select = (spec: PackageSpec) => {
    onChange(spec.name);
    setOpen(false);
  };

  if (disabled) {
    return <input type="text" readOnly value={value || ""} className={className} />;
  }

  const dropdownWidth = 380;
  const dropdownHeight = 350;
  const spaceBelow = window.innerHeight - coords.bottom;
  const spaceAbove = coords.top;
  const openUpward = spaceBelow < dropdownHeight && spaceAbove > spaceBelow;

  const portalStyle: React.CSSProperties = {
    position: "fixed",
    left: `${Math.max(10, Math.min(coords.left, window.innerWidth - Math.min(dropdownWidth, window.innerWidth * 0.9) - 10))}px`,
    width: `min(${dropdownWidth}px, 90vw)`,
    zIndex: 99999,
  };

  if (openUpward) {
    portalStyle.bottom = `${window.innerHeight - coords.top + 4}px`;
  } else {
    portalStyle.top = `${coords.bottom + 4}px`;
  }

  return (
    <div ref={ref} className="relative w-full">
      {/* ── Trigger ── */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`
          flex w-full items-center justify-between gap-1 rounded-lg border
          ${open ? "border-primary ring-2 ring-primary/20" : "border-border"}
          bg-card text-left px-3 py-2 text-body transition-colors hover:border-primary/90
          ${className}
        `}
      >
        {selected ? (
          <span className="flex items-center gap-2 min-w-0">
            <span
              className={`shrink-0 rounded border px-1.5 py-0.5 text-caption font-bold uppercase tracking-wide
                ${BADGE[selected.category] ?? "bg-muted text-muted-foreground border-border"}`}
            >
              {selected.category}
            </span>
            <span className="truncate font-medium text-foreground">{selected.name}</span>
          </span>
        ) : (
          <span className="text-muted-foreground/70">7. Package Type</span>
        )}
        <svg
          className={`shrink-0 h-4 w-4 text-muted-foreground/70 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {/* ── Dropdown panel via Portal ── */}
      {open && createPortal(
        <div
          className="package-type-portal-panel rounded-xl border border-border bg-card shadow-2xl flex flex-col overflow-hidden text-foreground"
          style={portalStyle}
        >
          {/* Header + Search */}
          <div className="sticky top-0 z-10 bg-primary px-4 py-2.5 text-primary-foreground rounded-t-xl shrink-0">
            <div className="flex items-center justify-between mb-2">
              <span className="text-caption font-bold uppercase tracking-widest">Select Package Type</span>
              <button type="button" onClick={() => setOpen(false)} className="text-primary-foreground/60 hover:text-primary-foreground text-section leading-none font-bold">×</button>
            </div>
            <div className="relative">
              <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-primary-foreground/50"
                fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search package type..."
                className="w-full rounded-lg bg-card/15 pl-8 pr-3 py-1.5 text-caption text-primary-foreground placeholder-white/50
                           border border-card/20 focus:outline-none focus:border-card/50"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          </div>

          {/* Scrollable list */}
          <div className="overflow-y-auto flex-1 max-h-[300px]">
            {filtered.length === 0 ? (
              <div className="px-4 py-6 text-center text-body text-muted-foreground/70">
                No package types match "{search}"
              </div>
            ) : (
              CATEGORY_ORDER.map((cat) => {
                const items = filtered.filter((p) => p.category === cat);
                if (items.length === 0) return null;
                return (
                  <div key={cat}>
                    {/* Category heading */}
                    <div className="px-4 py-1.5 bg-muted border-b border-border sticky top-0 z-[1]">
                      <span className="flex items-center gap-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-caption font-bold uppercase tracking-wide
                            ${BADGE[cat] ?? "bg-muted text-muted-foreground border-border"}`}
                        >
                          {cat}
                        </span>
                        <span className="text-caption text-muted-foreground/70">{items.length} type{items.length > 1 ? "s" : ""}</span>
                      </span>
                    </div>
                    {/* Items */}
                    {items.map((spec) => {
                      const isSelected = value === spec.name;
                      return (
                        <button
                          key={spec.name}
                          type="button"
                          onClick={() => select(spec)}
                          className={`
                            w-full text-left px-4 py-2 border-b border-border last:border-0
                            flex items-center gap-3 transition-colors group
                            ${isSelected
                              ? "bg-primary/5 border-l-4 border-l-primary"
                              : "hover:bg-blue-50 border-l-4 border-l-transparent"}
                          `}
                        >
                          <span
                            className={`text-body leading-snug flex-1
                              ${isSelected ? "text-primary font-semibold" : "text-foreground group-hover:text-primary/90"}`}
                          >
                            {spec.name}
                          </span>
                          {isSelected && (
                            <span className="text-caption text-primary font-bold shrink-0">✓</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default PackageTypeSelect;

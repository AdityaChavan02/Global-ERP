import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";

/* --- Container master data ------------------------------------------------- */

export interface ContainerSpec {
  type: string;   // display name, e.g. "20' Standard"
  dims: string;   // internal dimensions
  capacity: string;
  maxPayload: string;
  bestFor: string;
  category: string;   // e.g. "Dry", "Reefer", "Open Top" ...
  group: string;   // group heading
}

export const CONTAINER_SPECS: ContainerSpec[] = [
  // - Standard Dry
  { type: "20' Standard", dims: "589 × 234 × 238 cm", capacity: "26-33 CBM", maxPayload: "~28,200 kg", bestFor: "Dense cargo, general goods, LCL, storage", category: "Dry", group: "Standard Dry Containers" },
  { type: "40' Standard", dims: "1,200 × 234 × 238 cm", capacity: "56-67 CBM", maxPayload: "~28,800 kg", bestFor: "Electronics, furniture, general cargo", category: "Dry", group: "Standard Dry Containers" },
  { type: "40' HC (High Cube)", dims: "1,200 × 234 × 269 cm", capacity: "68-76 CBM", maxPayload: "~28,560 kg", bestFor: "Voluminous/light cargo, furniture, e-commerce", category: "Dry", group: "Standard Dry Containers" },
  { type: "45' HC (High Cube)", dims: "1,251 × 245 × 269 cm", capacity: "72-86 CBM", maxPayload: "~27,600 kg", bestFor: "High-volume cargo on specific trade lanes", category: "Dry", group: "Standard Dry Containers" },
  { type: "10' Standard", dims: "294 × 234 × 238 cm", capacity: "~14 CBM", maxPayload: "~10,000 kg", bestFor: "Small shipments, storage, LCL", category: "Dry", group: "Standard Dry Containers" },
  // - Reefer
  { type: "20' Reefer", dims: "538 × 228 × 218 cm", capacity: "~28 CBM", maxPayload: "~27,400 kg", bestFor: "Meat, fish, dairy, pharmaceuticals, flowers", category: "Reefer", group: "Reefer (Refrigerated) Containers" },
  { type: "40' Reefer", dims: "1,145 × 228 × 218 cm", capacity: "~60 CBM", maxPayload: "~27,700 kg", bestFor: "Fresh produce, frozen goods, chemicals", category: "Reefer", group: "Reefer (Refrigerated) Containers" },
  { type: "40' Reefer HC", dims: "1,145 × 228 × 249 cm", capacity: "~67 CBM", maxPayload: "~29,000 kg", bestFor: "Large palletised chilled/frozen cargo", category: "Reefer", group: "Reefer (Refrigerated) Containers" },
  // - Open Top
  { type: "20' Open Top", dims: "589 × 234 × 238 cm", capacity: "~32 CBM", maxPayload: "~28,200 kg", bestFor: "Tall machinery, steel coils, glass, timber", category: "Open Top", group: "Open-Top Containers" },
  { type: "40' Open Top", dims: "1,200 × 234 × 238 cm", capacity: "~66 CBM", maxPayload: "~26,500 kg", bestFor: "Oversized cargo loaded by crane from above", category: "Open Top", group: "Open-Top Containers" },
  // - Flat Rack
  { type: "20' Flat Rack", dims: "568 × 224 × 213 cm (deck)", capacity: "N/A (deck)", maxPayload: "~30,000 kg", bestFor: "Heavy machinery, pipes, boats, vehicles", category: "Flat Rack", group: "Flat Rack Containers" },
  { type: "40' Flat Rack", dims: "1,185 × 230 × 197 cm (deck)", capacity: "N/A (deck)", maxPayload: "~40,000-52,500 kg", bestFor: "Construction equipment, over-width cargo", category: "Flat Rack", group: "Flat Rack Containers" },
  // - Tank
  { type: "20' Tank", dims: "Cylindrical inside ISO frame", capacity: "~24,000 L", maxPayload: "~26,000 kg", bestFor: "Chemicals, fuels, food-grade liquids, gases", category: "Tank", group: "Tank Containers" },
  // - Specialised
  { type: "20' / 40' Side Opening", dims: "Same as standard dry", capacity: "Same as dry", maxPayload: "Same as dry", bestFor: "Side-loading, retail, project cargo", category: "Special", group: "Specialised Containers" },
  { type: "Ventilated (20')", dims: "~589 × 234 × 238 cm", capacity: "~26 CBM", maxPayload: "~28,000 kg", bestFor: "Coffee, cocoa, avocados - moisture-sensitive cargo", category: "Special", group: "Specialised Containers" },
  { type: "Bulk / Powder (20')", dims: "~589 × 234 × 238 cm", capacity: "~32 CBM", maxPayload: "~27,000 kg", bestFor: "Grain, rice, flour, cement, mineral powder", category: "Special", group: "Specialised Containers" },
  { type: "Car / Vehicle Carrier", dims: "Varies (internal ramps)", capacity: "2-4 cars", maxPayload: "~27,000 kg", bestFor: "Automobiles, motorcycles", category: "Special", group: "Specialised Containers" },
];

/* --- Category badge colours --------------------------------------------- */
const BADGE: Record<string, string> = {
  "Dry": "bg-sky-100 text-sky-700 border-sky-200",
  "Reefer": "bg-teal-100 text-teal-700 border-teal-200",
  "Open Top": "bg-orange-100 text-orange-700 border-orange-200",
  "Flat Rack": "bg-amber-100 text-amber-700 border-amber-200",
  "Tank": "bg-purple-100 text-purple-700 border-purple-200",
  "Special": "bg-rose-100 text-rose-700 border-rose-200",
};

/* --- Helpers ------------------------------------------------------------- */
const groups = Array.from(new Set(CONTAINER_SPECS.map((s) => s.group)));

/*
 * ═══════════════════════════════════════════════════════════════════════════
 *   COMPONENT  -  used INSIDE a table cell (compact trigger)
 * ═══════════════════════════════════════════════════════════════════════════
 */

interface ContainerTypeSelectProps {
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
  /** Extra class applied to the closed trigger button */
  className?: string;
  /** Compact mode: smaller trigger for table cells (default true) */
  compact?: boolean;
}

export const ContainerTypeSelect: React.FC<ContainerTypeSelectProps> = ({
  value,
  onChange,
  disabled = false,
  className = "",
  compact = true,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelStyle, setPanelStyle] = useState<React.CSSProperties>({});

  /* Close on outside click */
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        ref.current &&
        !ref.current.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useLayoutEffect(() => {
    if (!open) return;

    const positionPanel = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;

      const rect = trigger.getBoundingClientRect();
      const viewportPadding = 12;
      const panelWidth = Math.min(620, window.innerWidth - viewportPadding * 2);

      const left = Math.min(
        Math.max(rect.left, viewportPadding),
        window.innerWidth - panelWidth - viewportPadding,
      );
      const spaceBelow = window.innerHeight - rect.bottom - viewportPadding;
      const spaceAbove = rect.top - viewportPadding;
      const openAbove = spaceBelow < 300 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(220, Math.min(420, openAbove ? spaceAbove - 8 : spaceBelow - 8));

      setPanelStyle({
        position: "fixed",
        left,
        top: openAbove ? undefined : rect.bottom + 6,
        bottom: openAbove ? window.innerHeight - rect.top + 6 : undefined,
        width: panelWidth,
        maxHeight,
      });
    };

    positionPanel();
    window.addEventListener("resize", positionPanel);
    window.addEventListener("scroll", positionPanel, true);
    return () => {
      window.removeEventListener("resize", positionPanel);
      window.removeEventListener("scroll", positionPanel, true);
    };
  }, [open]);

  const selected = CONTAINER_SPECS.find((s) => s.type === value);

  const select = (spec: ContainerSpec) => {
    onChange(spec.type);
    setOpen(false);
  };

  /* - Disabled view - */
  if (disabled) {
    return (
      <input
        type="text"
        readOnly
        value={value || ""}
        className={className}
      />
    );
  }

  return (
    <div ref={ref} className="relative">

      {/* - Trigger - */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`
          flex min-h-10 w-full items-center justify-between gap-2 rounded border
          ${open ? "border-primary ring-1 ring-primary/30" : "border-border"}
          bg-card text-left transition-colors hover:border-primary/90
          ${compact ? "px-3 py-2 text-body" : "px-4 py-2.5 text-body"}
          ${className}
        `}
      >
        {selected ? (
          <span className="flex min-w-0 items-center gap-2" title={selected.type}>
            <span
              className={`shrink-0 rounded border px-1.5 py-0.5 text-caption font-bold uppercase tracking-wide
                ${BADGE[selected.category] ?? "bg-muted text-muted-foreground border-border"}`}
            >
              {selected.category}
            </span>
            <span className="truncate font-semibold text-foreground">{selected.type}</span>
          </span>
        ) : (
          <span className="whitespace-nowrap text-muted-foreground">Select container type</span>
        )}

        {/* chevron */}
        <svg
          className={`shrink-0 h-3.5 w-3.5 text-muted-foreground/70 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {/* - Dropdown panel - */}
      {open && typeof document !== "undefined" && createPortal(
        <div
          ref={panelRef}
          role="listbox"
          className="z-[9999] overflow-y-auto rounded-xl border border-border bg-card shadow-2xl"
          style={panelStyle}
        >
          {/* Header */}
          <div className="sticky top-0 z-10 flex items-center justify-between bg-primary px-4 py-2.5 text-primary-foreground rounded-t-xl">
            <span className="text-caption font-bold uppercase tracking-widest">Select Container Type</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-primary-foreground/60 hover:text-primary-foreground text-section leading-none"
            >
              ×
            </button>
          </div>

          {/* Column labels */}
          <div className="grid grid-cols-[auto_1fr_auto_auto] gap-x-3 bg-muted border-b border-border px-4 py-1.5 text-caption font-bold uppercase tracking-widest text-muted-foreground/70">
            <span>Type</span>
            <span>Dimensions (L×W×H)</span>
            <span>Capacity</span>
            <span>Max Payload</span>
          </div>

          {/* Groups */}
          {groups.map((group) => {
            const specs = CONTAINER_SPECS.filter((s) => s.group === group);
            return (
              <div key={group}>

                {/* Group heading */}
                <div className="px-4 py-1.5 bg-muted border-b border-border">
                  <span className="text-caption font-bold text-muted-foreground uppercase tracking-widest">{group}</span>
                </div>

                {/* Rows */}
                {specs.map((spec) => {
                  const isSelected = value === spec.type;
                  return (
                    <button
                      key={spec.type}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => select(spec)}
                      className={`
                        w-full text-left px-4 py-2.5 border-b border-border last:border-0
                        transition-colors group
                        ${isSelected
                          ? "bg-primary/8 border-l-4 border-l-primary"
                          : "hover:bg-blue-50 border-l-4 border-l-transparent"}
                      `}
                    >
                      {/* Row: type + badge | dims | capacity | payload */}
                      <div className="flex items-start gap-3">

                        {/* Left: name + badge */}
                        <div className="w-44 shrink-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`inline-block rounded border px-1.5 py-0.5 text-caption font-bold uppercase tracking-wide
                                ${BADGE[spec.category] ?? "bg-muted text-muted-foreground border-border"}`}
                            >
                              {spec.category}
                            </span>
                            {isSelected && (
                              <span className="text-caption text-primary font-bold">✓ Selected</span>
                            )}
                          </div>
                          <div
                            className={`mt-0.5 text-caption font-semibold leading-tight
                              ${isSelected ? "text-primary" : "text-foreground group-hover:text-primary/90"}`}
                          >
                            {spec.type}
                          </div>
                        </div>

                        {/* Middle: dims + best for */}
                        <div className="flex-1 min-w-0">
                          <div className="text-caption text-muted-foreground font-mono">{spec.dims}</div>
                          <div className="text-caption text-muted-foreground/70 truncate mt-0.5">{spec.bestFor}</div>
                        </div>

                        {/* Right: capacity + payload */}
                        <div className="shrink-0 text-right">
                          <div className="text-caption font-semibold text-foreground">{spec.capacity}</div>
                          <div className="text-caption text-muted-foreground/70">{spec.maxPayload}</div>
                        </div>

                      </div>
                    </button>
                  );
                })}

              </div>
            );
          })}
        </div>,
        document.body,
      )}

    </div>
  );
};

export default ContainerTypeSelect;
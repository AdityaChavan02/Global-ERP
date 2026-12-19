import React, { useState, useRef, useEffect } from "react";

/* ─── Types ────────────────────────────────────────────────────────────────── */
interface Incoterm {
  code: string;        // e.g. "EXW"
  name: string;        // e.g. "Ex Works"
  description: string; // e.g. "Buyer takes full responsibility, costs, and risk..."
}

interface IncotermInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

/* ─── Incoterms Data ───────────────────────────────────────────────────────── */
const INCOTERMS_DATA: Incoterm[] = [
  {
    code: "EXW",
    name: "Ex Works",
    description: "Buyer takes full responsibility, costs, and risk from the seller's premises."
  },
  {
    code: "FCA",
    name: "Free Carrier",
    description: "Seller delivers goods cleared for export to the buyer's chosen carrier at a named place."
  },
  {
    code: "CPT",
    name: "Carriage Paid To",
    description: "Seller pays freight to the destination, but risk transfers to the buyer when handed to the first carrier."
  },
  {
    code: "CIP",
    name: "Carriage and Insurance Paid To",
    description: "Same as CPT, plus the seller needs to purchase transport insurance."
  },
  {
    code: "DAP",
    name: "Delivered at Place",
    description: "Seller delivers goods to the destination, ready for unloading, assuming all risks up to that point."
  },
  {
    code: "DPU",
    name: "Delivered at Place Unloaded",
    description: "Seller assumes all risks and costs to deliver and physically unload the goods at the named place."
  },
  {
    code: "DDP",
    name: "Delivered Duty Paid",
    description: "Seller handles everything-including delivery, import duties, and taxes-right up to the buyer's door."
  },
  {
    code: "FAS",
    name: "Free Alongside Ship",
    description: "Seller delivers goods next to the ship at the named port; buyer takes the risk from there."
  },
  {
    code: "FOB",
    name: "Free On Board",
    description: "Seller loads the goods onto the ship; risk transfers once goods are safely on board."
  },
  {
    code: "CFR",
    name: "Cost and Freight",
    description: "Seller pays freight to the destination port, but risk transfers once goods are loaded on the ship."
  },
  {
    code: "CIF",
    name: "Cost, Insurance, and Freight",
    description: "Same as CFR, plus the seller needs to also provide marine insurance."
  }
];

/* ─── Score function for ranking results ────────────────────────────────────── */
function score(item: Incoterm, q: string): number {
  const ql = q.toLowerCase();
  if (item.code.toLowerCase() === ql) return 100;
  if (item.code.toLowerCase().startsWith(ql)) return 90;
  if (item.name.toLowerCase().startsWith(ql)) return 80;
  if (item.name.toLowerCase().includes(ql)) return 60;
  if (item.description.toLowerCase().includes(ql)) return 30;
  return 0;
}

/* ─── Display formatter ─────────────────────────────────────────────────────── */
function formatDisplay(i: Incoterm): string {
  return `${i.code} - ${i.name}`;
}

/* ═══════════════════════════════════════════════════════════════════════════════
   COMPONENT
   ═══════════════════════════════════════════════════════════════════════════════ */
export const IncotermInput: React.FC<IncotermInputProps> = ({
  value,
  onChange,
  disabled = false,
  className = "",
}) => {
  const [query, setQuery] = useState(value);
  const [results, setResults] = useState<Incoterm[]>([]);
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  /* Sync external value changes */
  useEffect(() => { setQuery(value); }, [value]);

  /* Close dropdown on click outside */
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  /* Filter items instantly */
  const filterResults = (q: string) => {
    if (!q.trim()) {
      setResults([]);
      setOpen(false);
      return;
    }
    const ql = q.toLowerCase();
    const scored = INCOTERMS_DATA.map((item) => ({ item, s: score(item, ql) }))
      .filter(({ s }) => s > 0)
      .sort((x, y) => y.s - x.s)
      .map(({ item }) => item);
    
    setResults(scored);
    setHighlightIdx(0);
    setOpen(scored.length > 0);
  };

  /* Keyboard navigation */
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results[highlightIdx]) select(results[highlightIdx]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  /* Scroll highlighted item into view */
  useEffect(() => {
    const el = listRef.current?.children[highlightIdx] as HTMLElement;
    el?.scrollIntoView({ block: "nearest" });
  }, [highlightIdx]);

  const select = (i: Incoterm) => {
    const display = formatDisplay(i);
    setQuery(display);
    onChange(display);
    setOpen(false);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setQuery(v);
    onChange(v);
    filterResults(v);
  };

  if (disabled) {
    return <input type="text" value={value} disabled className={className} />;
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        {/* Search icon */}
        <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/70"
          fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
        </svg>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={handleChange}
          onFocus={() => {
            // Show all options if empty, otherwise filter
            if (!query.trim()) {
              setResults(INCOTERMS_DATA);
              setHighlightIdx(0);
              setOpen(true);
            } else {
              filterResults(query);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search or select Incoterm..."
          autoComplete="off"
          spellCheck={false}
          className={`${className} pl-8 pr-8`}
        />
        {/* Clear button */}
        {query ? (
          <button type="button"
            onClick={() => { setQuery(""); onChange(""); setResults([]); setOpen(false); inputRef.current?.focus(); }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground/70 hover:text-foreground text-body leading-none">
            ×
          </button>
        ) : null}
      </div>

      {/* Dropdown */}
      {open && results.length > 0 && (
        <ul ref={listRef}
          className="absolute z-[9999] mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-border bg-card shadow-xl text-body"
          style={{ minWidth: "320px" }}>
          {results.map((item, i) => (
            <li key={`${item.code}-${i}`}
              onMouseDown={() => select(item)}
              onMouseEnter={() => setHighlightIdx(i)}
              className={`flex items-start gap-3 px-3 py-2.5 cursor-pointer transition-colors
                ${i === highlightIdx ? "bg-primary text-primary-foreground" : "hover:bg-blue-50"}`}>
              {/* Code badge */}
              <span className={`shrink-0 w-14 rounded px-1.5 py-0.5 text-center text-caption font-bold tracking-wider
                ${i === highlightIdx ? "bg-card/20 text-primary-foreground" : "bg-primary text-primary-foreground"}`}>
                {item.code}
              </span>
              {/* Details */}
              <div className="min-w-0 flex-1">
                <p className={`font-semibold text-caption leading-tight ${i === highlightIdx ? "text-primary-foreground" : "text-foreground"}`}>
                  {item.name}
                </p>
                <p className={`text-caption mt-0.5 leading-normal ${i === highlightIdx ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                  {item.description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default IncotermInput;

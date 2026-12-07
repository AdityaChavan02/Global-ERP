/**
 * AirportSearchInput
 *
 * Loads airports.csv from /public once (cached globally), then provides
 * a fast in-memory searchable combobox.
 *
 * CSV columns used: Continent, Region, Country/Territory, Location, Airport, IATA Code, State/Province (if any)
 *
 * Place your airports CSV at:  Frontend/public/airports.csv
 *
 * Usage:
 *   <AirportSearchInput
 *     value={value}
 *     onChange={setValue}
 *     placeholder="Search airport..."
 *     mode="airport"   // "airport" | "iata" - controls display format
 *   />
 */

import React, { useState, useRef, useEffect, useCallback } from "react";

/* ─── Types ────────────────────────────────────────────────────────────────── */
interface Airport {
    iata: string;           // e.g. "BOM"
    name: string;           // e.g. "Bombay/Mumbai"
    location: string;       // e.g. "Mumbai" (Location column)
    country: string;        // e.g. "India"
    continent: string;      // e.g. "Asia"
    region: string;         // e.g. "South Asia"
    state: string;          // e.g. "Maharashtra"
    type?: string;
}

export type AirportMode = "airport" | "iata";

interface AirportSearchInputProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    disabled?: boolean;
    className?: string;
    /** "airport" shows "BOM - Mumbai (IN)" | "iata" shows just the IATA code */
    mode?: AirportMode;
}

/* ─── Module-level cache (shared across all instances) ─────────────────────── */
let _cache: Airport[] | null = null;
let _loading = false;
let _listeners: Array<() => void> = [];

function notifyListeners() {
    _listeners.forEach((fn) => fn());
    _listeners = [];
}

async function loadAirports(): Promise<Airport[]> {
    if (_cache) return _cache;
    if (_loading) {
        return new Promise((resolve) => {
            _listeners.push(() => resolve(_cache!));
        });
    }
    _loading = true;
    try {
        const res = await fetch("/airports.csv");
        if (!res.ok) throw new Error("Failed to fetch airports.csv");
        const text = await res.text();
        const rows = text.split(/\r?\n/);

        // Parse header with new format
        const headers = rows[0].split(",").map((h) => h.replace(/"/g, "").trim());
        const idx = {
            continent: headers.indexOf("Continent"),
            region: headers.indexOf("Region"),
            country: headers.indexOf("Country/Territory"),
            location: headers.indexOf("Location"),
            name: headers.indexOf("Airport"),
            iata: headers.indexOf("IATA Code"),
            state: headers.indexOf("State/Province (if any)"),
        };

        const airports: Airport[] = [];
        for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            if (!row.trim()) continue;
            const cols = splitCsvRow(row);
            const iata = (cols[idx.iata] || "").replace(/"/g, "").trim();

            // Skip if IATA code is missing or invalid
            if (!iata || iata.length !== 3) continue;

            airports.push({
                iata,
                name: (cols[idx.name] || "").replace(/"/g, "").trim(),
                location: (cols[idx.location] || "").replace(/"/g, "").trim(),
                country: (cols[idx.country] || "").replace(/"/g, "").trim(),
                continent: (cols[idx.continent] || "").replace(/"/g, "").trim(),
                region: (cols[idx.region] || "").replace(/"/g, "").trim(),
                state: (cols[idx.state] || "").replace(/"/g, "").trim(),
            });
        }

        // Sort alphabetically by IATA
        airports.sort((a, b) => a.iata.localeCompare(b.iata));

        _cache = airports;
        notifyListeners();
        return airports;
    } catch (err) {
        console.error("AirportSearchInput: failed to load airports.csv", err);
        _cache = [];
        notifyListeners();
        return [];
    } finally {
        _loading = false;
    }
}

/** Naive but fast CSV row splitter that handles double-quoted fields */
function splitCsvRow(row: string): string[] {
    const result: string[] = [];
    let cur = "";
    let inQuote = false;
    for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === '"') { inQuote = !inQuote; }
        else if (ch === "," && !inQuote) { result.push(cur); cur = ""; }
        else { cur += ch; }
    }
    result.push(cur);
    return result;
}

/* ─── Score function for ranking results ────────────────────────────────────── */
function score(airport: Airport, q: string): number {
    const ql = q.toLowerCase();
    if (airport.iata.toLowerCase() === ql) return 100;
    if (airport.iata.toLowerCase().startsWith(ql)) return 90;
    if (airport.location.toLowerCase().startsWith(ql)) return 80;
    if (airport.name.toLowerCase().startsWith(ql)) return 70;
    if (airport.location.toLowerCase().includes(ql)) return 60;
    if (airport.name.toLowerCase().includes(ql)) return 50;
    if (airport.country.toLowerCase() === ql) return 40;
    if (airport.country.toLowerCase().includes(ql)) return 35;
    if (airport.region.toLowerCase().includes(ql)) return 30;
    return 0;
}

/* ─── Display formatter ─────────────────────────────────────────────────────── */
function formatDisplay(a: Airport, mode: AirportMode): string {
    if (mode === "iata") return a.iata;
    // After selection: show "IATA | Airport Name | Country"
    return `${a.iata} | ${a.name}${a.country ? ` | ${a.country}` : ""}`;
}

/* ═══════════════════════════════════════════════════════════════════════════════
   COMPONENT
   ═══════════════════════════════════════════════════════════════════════════════ */
export const AirportSearchInput: React.FC<AirportSearchInputProps> = ({
    value,
    onChange,
    placeholder = "Search airport (IATA, city, name)...",
    disabled = false,
    className = "",
    mode = "airport",
}) => {
    const [airports, setAirports] = useState<Airport[]>(_cache || []);
    const [query, setQuery] = useState(value);
    const [results, setResults] = useState<Airport[]>([]);
    const [open, setOpen] = useState(false);
    const [loadingCsv, setLoadingCsv] = useState(!_cache);
    const [highlightIdx, setHighlightIdx] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLUListElement>(null);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    /* Load airports CSV once */
    useEffect(() => {
        if (_cache) { setAirports(_cache); setLoadingCsv(false); return; }
        setLoadingCsv(true);
        loadAirports().then((data) => { setAirports(data); setLoadingCsv(false); });
    }, []);

    /* Sync external value */
    useEffect(() => { setQuery(value); }, [value]);

    /* Close on outside click */
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    /* Debounced search */
    const search = useCallback((q: string) => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        if (!q.trim()) { setResults([]); setOpen(false); return; }
        debounceRef.current = setTimeout(() => {
            const ql = q.toLowerCase();
            const scored = airports
                .map((a) => ({ a, s: score(a, ql) }))
                .filter(({ s }) => s > 0)
                .sort((x, y) => {
                    if (y.s !== x.s) return y.s - x.s;
                    // Secondary: alphabetical by name
                    return x.a.name.localeCompare(y.a.name);
                })
                .slice(0, 12)
                .map(({ a }) => a);
            setResults(scored);
            setHighlightIdx(0);
            setOpen(scored.length > 0);
        }, 120);
    }, [airports]);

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

    const select = (a: Airport) => {
        const display = formatDisplay(a, mode);
        setQuery(display);
        onChange(display);
        setOpen(false);
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const v = e.target.value;
        setQuery(v);
        onChange(v);
        search(v);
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
                    onFocus={() => { if (results.length > 0) setOpen(true); }}
                    onKeyDown={handleKeyDown}
                    placeholder={loadingCsv ? "Loading airports..." : placeholder}
                    disabled={loadingCsv}
                    autoComplete="off"
                    spellCheck={false}
                    className={`${className} pl-8 pr-8`}
                />
                {/* Loading spinner / clear button */}
                {loadingCsv ? (
                    <svg className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-muted-foreground/70"
                        fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                    </svg>
                ) : query ? (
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
                    {results.map((a, i) => (
                        <li key={`${a.iata}-${i}`}
                            onMouseDown={() => select(a)}
                            onMouseEnter={() => setHighlightIdx(i)}
                            className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors
                                ${i === highlightIdx ? "bg-primary text-primary-foreground" : "hover:bg-blue-50"}`}>
                            {/* IATA badge */}
                            <span className={`shrink-0 w-11 rounded px-1.5 py-0.5 text-center text-caption font-bold tracking-wider
                                ${i === highlightIdx ? "bg-card/20 text-primary-foreground" : "bg-primary text-primary-foreground"}`}>
                                {a.iata}
                            </span>
                            {/* Name + location + country */}
                            <div className="min-w-0 flex-1">
                                <p className={`truncate font-medium text-caption ${i === highlightIdx ? "text-primary-foreground" : "text-foreground"}`}>
                                    {a.name}
                                    {a.location && a.name !== a.location && (
                                        <span className={`ml-1 font-normal ${i === highlightIdx ? "text-primary-foreground/70" : "text-muted-foreground/70"}`}>
                                            ({a.location})
                                        </span>
                                    )}
                                </p>
                                <p className={`text-caption ${i === highlightIdx ? "text-primary-foreground/70" : "text-muted-foreground/70"}`}>
                                    {a.country}{a.region ? ` · ${a.region}` : ""}{a.continent ? ` · ${a.continent}` : ""}
                                </p>
                            </div>
                        </li>
                    ))}
                    <li className="px-3 py-1.5 text-caption text-muted-foreground/70 border-t border-border bg-muted select-none">
                        {airports.length.toLocaleString()} airports loaded · Showing top {results.length} matches
                    </li>
                </ul>
            )}
        </div>
    );
};

export default AirportSearchInput;

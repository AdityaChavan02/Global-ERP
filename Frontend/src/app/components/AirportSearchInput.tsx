/**
 * AirportSearchInput
 *
 * Loads airports.csv from /public once (cached globally), then provides
 * a fast in-memory searchable combobox.
 *
 * CSV columns used: iata_code, name, municipality, iso_country, icao_code, type
 *
 * Place your airports CSV at:  Frontend/public/airports.csv
 *
 * Usage:
 *   <AirportSearchInput
 *     value={value}
 *     onChange={setValue}
 *     placeholder="Search airport…"
 *     mode="airport"   // "airport" | "iata" — controls display format
 *   />
 */

import React, { useState, useRef, useEffect, useCallback } from "react";

/* ─── Types ────────────────────────────────────────────────────────────────── */
interface Airport {
    iata: string;       // e.g. "BOM"
    icao: string;       // e.g. "VABB"
    name: string;       // e.g. "Chhatrapati Shivaji Maharaj International Airport"
    city: string;       // e.g. "Mumbai"
    country: string;    // e.g. "IN"
    type: string;       // e.g. "large_airport"
}

export type AirportMode = "airport" | "iata";

interface AirportSearchInputProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    disabled?: boolean;
    className?: string;
    /** "airport" shows "BOM — Mumbai (IN)" | "iata" shows just the IATA code */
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
        // Parse header — works with both full and slim CSV
        const headers = rows[0].split(",").map((h) => h.replace(/"/g, "").trim());
        const idx = {
            iata: headers.indexOf("iata_code"),
            icao: headers.indexOf("icao_code"),
            name: headers.indexOf("name"),
            city: headers.indexOf("municipality"),
            country: headers.indexOf("iso_country"),
            type: headers.indexOf("type"),
        };
        const airports: Airport[] = [];
        for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            if (!row.trim()) continue;
            const cols = splitCsvRow(row);
            const iata = (cols[idx.iata] || "").replace(/"/g, "").trim();
            if (!iata || iata.length !== 3) continue; // pre-filtered CSV already clean
            airports.push({
                iata,
                icao: (cols[idx.icao] || "").replace(/"/g, "").trim(),
                name: (cols[idx.name] || "").replace(/"/g, "").trim(),
                city: (cols[idx.city] || "").replace(/"/g, "").trim(),
                country: (cols[idx.country] || "").replace(/"/g, "").trim(),
                type: (cols[idx.type] || "").replace(/"/g, "").trim(),
            });
        }
        // Sort: large airports first, then by IATA
        airports.sort((a, b) => {
            const order = { large_airport: 0, medium_airport: 1, small_airport: 2 };
            const diff = (order[a.type as keyof typeof order] ?? 3) - (order[b.type as keyof typeof order] ?? 3);
            return diff !== 0 ? diff : a.iata.localeCompare(b.iata);
        });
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

/* ─── Type badge colour ─────────────────────────────────────────────────────── */
function typeBadge(type: string) {
    if (type === "large_airport") return "bg-blue-100 text-blue-800";
    if (type === "medium_airport") return "bg-sky-100 text-sky-700";
    return "bg-gray-100 text-gray-600";
}
function typeLabel(type: string) {
    if (type === "large_airport") return "Large";
    if (type === "medium_airport") return "Medium";
    return "Small";
}

/* ─── Score function for ranking results ────────────────────────────────────── */
function score(airport: Airport, q: string): number {
    const ql = q.toLowerCase();
    if (airport.iata.toLowerCase() === ql) return 100;
    if (airport.iata.toLowerCase().startsWith(ql)) return 90;
    if (airport.city.toLowerCase().startsWith(ql)) return 80;
    if (airport.name.toLowerCase().startsWith(ql)) return 70;
    if (airport.city.toLowerCase().includes(ql)) return 60;
    if (airport.name.toLowerCase().includes(ql)) return 50;
    if (airport.country.toLowerCase() === ql) return 40;
    if (airport.icao.toLowerCase().startsWith(ql)) return 30;
    return 0;
}

/* ─── Display formatter ─────────────────────────────────────────────────────── */
function formatDisplay(a: Airport, mode: AirportMode): string {
    if (mode === "iata") return a.iata;
    const city = a.city || a.name;
    return `${a.iata} — ${city}${a.country ? `, ${a.country}` : ""}`;
}

/* ═══════════════════════════════════════════════════════════════════════════════
   COMPONENT
   ═══════════════════════════════════════════════════════════════════════════════ */
export const AirportSearchInput: React.FC<AirportSearchInputProps> = ({
    value,
    onChange,
    placeholder = "Search airport (IATA, city, name)…",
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
                    // Secondary: large airports first
                    const order = { large_airport: 0, medium_airport: 1, small_airport: 2 };
                    return (order[x.a.type as keyof typeof order] ?? 3) - (order[y.a.type as keyof typeof order] ?? 3);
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
                <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400"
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
                    placeholder={loadingCsv ? "Loading airports…" : placeholder}
                    disabled={loadingCsv}
                    autoComplete="off"
                    spellCheck={false}
                    className={`${className} pl-8 pr-8`}
                />
                {/* Loading spinner / clear button */}
                {loadingCsv ? (
                    <svg className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-gray-400"
                        fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                    </svg>
                ) : query ? (
                    <button type="button"
                        onClick={() => { setQuery(""); onChange(""); setResults([]); setOpen(false); inputRef.current?.focus(); }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-base leading-none">
                        ×
                    </button>
                ) : null}
            </div>

            {/* Dropdown */}
            {open && results.length > 0 && (
                <ul ref={listRef}
                    className="absolute z-[9999] mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-xl text-sm"
                    style={{ minWidth: "320px" }}>
                    {results.map((a, i) => (
                        <li key={`${a.iata}-${i}`}
                            onMouseDown={() => select(a)}
                            onMouseEnter={() => setHighlightIdx(i)}
                            className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors
                                ${i === highlightIdx ? "bg-[#010073] text-white" : "hover:bg-blue-50"}`}>
                            {/* IATA badge */}
                            <span className={`shrink-0 w-11 rounded px-1.5 py-0.5 text-center text-xs font-bold tracking-wider
                                ${i === highlightIdx ? "bg-white/20 text-white" : "bg-[#010073] text-white"}`}>
                                {a.iata}
                            </span>
                            {/* Name + city */}
                            <div className="min-w-0 flex-1">
                                <p className={`truncate font-medium text-xs ${i === highlightIdx ? "text-white" : "text-gray-800"}`}>
                                    {a.city || a.name}
                                    {a.city && a.name !== a.city && (
                                        <span className={`ml-1 font-normal ${i === highlightIdx ? "text-white/70" : "text-gray-400"}`}>
                                            — {a.name.length > 40 ? a.name.slice(0, 40) + "…" : a.name}
                                        </span>
                                    )}
                                </p>
                                <p className={`text-[10px] ${i === highlightIdx ? "text-white/70" : "text-gray-400"}`}>
                                    {a.icao && a.icao !== "\\N" ? `ICAO: ${a.icao} · ` : ""}{a.country}
                                </p>
                            </div>
                            {/* Type badge */}
                            <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase
                                ${i === highlightIdx ? "bg-white/20 text-white" : typeBadge(a.type)}`}>
                                {typeLabel(a.type)}
                            </span>
                        </li>
                    ))}
                    <li className="px-3 py-1.5 text-[10px] text-gray-400 border-t border-gray-100 bg-gray-50 select-none">
                        {airports.length.toLocaleString()} airports loaded · Showing top {results.length} matches
                    </li>
                </ul>
            )}
        </div>
    );
};

export default AirportSearchInput;

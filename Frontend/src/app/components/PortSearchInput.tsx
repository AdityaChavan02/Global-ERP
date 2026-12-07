import React, { useState, useRef, useEffect, useCallback } from "react";

/* ─── Types ────────────────────────────────────────────────────────────────── */
interface Port {
    code: string;       // e.g. "AK-CDV"
    type: string;       // e.g. "Port"
    name: string;       // e.g. "CORDOVA"
    country: string;    // e.g. "ALASKA, USA"
}

interface PortSearchInputProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    disabled?: boolean;
    className?: string;
}

/* ─── Module-level cache (shared across all instances) ─────────────────────── */
let _cache: Port[] | null = null;
let _loading = false;
let _listeners: Array<() => void> = [];

function notifyListeners() {
    _listeners.forEach((fn) => fn());
    _listeners = [];
}

async function loadPorts(): Promise<Port[]> {
    if (_cache) return _cache;
    if (_loading) {
        return new Promise((resolve) => {
            _listeners.push(() => resolve(_cache!));
        });
    }
    _loading = true;
    try {
        const res = await fetch("/World_ports.csv");
        if (!res.ok) throw new Error("Failed to fetch World_ports.csv");
        const text = await res.text();
        const rows = text.split(/\r?\n/);
        
        // Parse headers
        const headers = rows[0].split(",").map((h) => h.replace(/"/g, "").trim());
        const idx = {
            code: headers.indexOf("CODE"),
            type: headers.indexOf("Type"),
            name: headers.indexOf("NAME"),
            country: headers.indexOf("COUNTRY"),
        };
        
        const ports: Port[] = [];
        for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            if (!row.trim()) continue;
            const cols = splitCsvRow(row);
            const code = (cols[idx.code] || "").replace(/"/g, "").trim();
            if (!code) continue;
            
            ports.push({
                code,
                type: (cols[idx.type] || "").replace(/"/g, "").trim(),
                name: (cols[idx.name] || "").replace(/"/g, "").trim(),
                country: (cols[idx.country] || "").replace(/"/g, "").trim(),
            });
        }
        
        // Sort: Ports first, then ICDs, then by name
        ports.sort((a, b) => {
            const order = { Port: 0, ICD: 1 };
            const diff = (order[a.type as keyof typeof order] ?? 2) - (order[b.type as keyof typeof order] ?? 2);
            return diff !== 0 ? diff : a.name.localeCompare(b.name);
        });
        
        _cache = ports;
        notifyListeners();
        return ports;
    } catch (err) {
        console.error("PortSearchInput: failed to load World_ports.csv", err);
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

/* ─── Type badge styling ─────────────────────────────────────────────────── */
function typeBadge(type: string) {
    if (type === "Port") return "bg-blue-100 text-blue-800";
    if (type === "ICD") return "bg-purple-100 text-purple-800";
    return "bg-muted text-muted-foreground";
}

/* ─── Score function for ranking results ────────────────────────────────────── */
function score(port: Port, q: string): number {
    const ql = q.toLowerCase();
    if (port.code.toLowerCase() === ql) return 100;
    if (port.code.toLowerCase().startsWith(ql)) return 90;
    if (port.name.toLowerCase().startsWith(ql)) return 80;
    if (port.name.toLowerCase().includes(ql)) return 60;
    if (port.country.toLowerCase().startsWith(ql)) return 40;
    if (port.country.toLowerCase().includes(ql)) return 20;
    return 0;
}

/* ─── Display formatter ─────────────────────────────────────────────────────── */
function formatDisplay(p: Port): string {
    return `${p.name} (${p.code}), ${p.country}`;
}

/* ═══════════════════════════════════════════════════════════════════════════════
   COMPONENT
   ═══════════════════════════════════════════════════════════════════════════════ */
export const PortSearchInput: React.FC<PortSearchInputProps> = ({
    value,
    onChange,
    placeholder = "Search port (code, name, country)...",
    disabled = false,
    className = "",
}) => {
    const [ports, setPorts] = useState<Port[]>(_cache || []);
    const [query, setQuery] = useState(value);
    const [results, setResults] = useState<Port[]>([]);
    const [open, setOpen] = useState(false);
    const [loadingCsv, setLoadingCsv] = useState(!_cache);
    const [highlightIdx, setHighlightIdx] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLUListElement>(null);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    /* Load ports CSV once */
    useEffect(() => {
        if (_cache) { setPorts(_cache); setLoadingCsv(false); return; }
        setLoadingCsv(true);
        loadPorts().then((data) => { setPorts(data); setLoadingCsv(false); });
    }, []);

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

    /* Debounced search */
    const search = useCallback((q: string) => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        if (!q.trim()) { setResults([]); setOpen(false); return; }
        debounceRef.current = setTimeout(() => {
            const ql = q.toLowerCase();
            const scored = ports
                .map((p) => ({ p, s: score(p, ql) }))
                .filter(({ s }) => s > 0)
                .sort((x, y) => {
                    if (y.s !== x.s) return y.s - x.s;
                    const order = { Port: 0, ICD: 1 };
                    return (order[x.p.type as keyof typeof order] ?? 2) - (order[y.p.type as keyof typeof order] ?? 2);
                })
                .slice(0, 15)
                .map(({ p }) => p);
            setResults(scored);
            setHighlightIdx(0);
            setOpen(scored.length > 0);
        }, 120);
    }, [ports]);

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

    const select = (p: Port) => {
        const display = formatDisplay(p);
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
                    placeholder={loadingCsv ? "Loading ports..." : placeholder}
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
                    {results.map((p, i) => (
                        <li key={`${p.code}-${i}`}
                            onMouseDown={() => select(p)}
                            onMouseEnter={() => setHighlightIdx(i)}
                            className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors
                                ${i === highlightIdx ? "bg-primary text-primary-foreground" : "hover:bg-blue-50"}`}>
                            {/* Code badge */}
                            <span className={`shrink-0 w-16 rounded px-1.5 py-0.5 text-center text-caption font-bold tracking-wider
                                ${i === highlightIdx ? "bg-card/20 text-primary-foreground" : "bg-primary text-primary-foreground"}`}>
                                {p.code}
                            </span>
                            {/* Name + country */}
                            <div className="min-w-0 flex-1">
                                <p className={`truncate font-medium text-caption ${i === highlightIdx ? "text-primary-foreground" : "text-foreground"}`}>
                                    {p.name}
                                </p>
                                <p className={`text-caption ${i === highlightIdx ? "text-primary-foreground/70" : "text-muted-foreground/70"}`}>
                                    {p.country}
                                </p>
                            </div>
                            {/* Type badge */}
                            <span className={`shrink-0 rounded px-1.5 py-0.5 text-caption font-semibold uppercase
                                ${i === highlightIdx ? "bg-card/20 text-primary-foreground" : typeBadge(p.type)}`}>
                                {p.type}
                            </span>
                        </li>
                    ))}
                    <li className="px-3 py-1.5 text-caption text-muted-foreground/70 border-t border-border bg-muted select-none">
                        {ports.length.toLocaleString()} ports loaded · Showing top {results.length} matches
                    </li>
                </ul>
            )}
        </div>
    );
};

export default PortSearchInput;

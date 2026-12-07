import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface HsCodeRecord {
    section: string;
    hscode: string;
    description: string;
    parent: string;
    level: string;
}

interface HsCodeSearchInputProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    disabled?: boolean;
    className?: string;
}

let hsCodeCache: HsCodeRecord[] | null = null;
let hsCodeLoading: Promise<HsCodeRecord[]> | null = null;

function splitCsvRow(row: string): string[] {
    const columns: string[] = [];
    let current = "";
    let quoted = false;

    for (let index = 0; index < row.length; index += 1) {
        const character = row[index];

        if (character === '"') {
            if (quoted && row[index + 1] === '"') {
                current += '"';
                index += 1;
            } else {
                quoted = !quoted;
            }
        } else if (character === "," && !quoted) {
            columns.push(current);
            current = "";
        } else {
            current += character;
        }
    }

    columns.push(current);
    return columns;
}

async function loadHsCodes(): Promise<HsCodeRecord[]> {
    if (hsCodeCache) return hsCodeCache;
    if (hsCodeLoading) return hsCodeLoading;

    hsCodeLoading = fetch("/harmonized-system.csv")
        .then(async (response) => {
            if (!response.ok) throw new Error("Failed to fetch harmonized-system.csv");

            const text = await response.text();
            const rows = text.split(/\r?\n/);
            const headers = splitCsvRow(rows[0]).map((header) => header.trim().toLowerCase());
            const indexes = {
                section: headers.indexOf("section"),
                hscode: headers.indexOf("hscode"),
                description: headers.indexOf("description"),
                parent: headers.indexOf("parent"),
                level: headers.indexOf("level"),
            };

            const records = rows.slice(1).flatMap((row) => {
                if (!row.trim()) return [];
                const columns = splitCsvRow(row);
                const hscode = columns[indexes.hscode]?.trim() ?? "";
                if (!hscode) return [];

                return [{
                    section: columns[indexes.section]?.trim() ?? "",
                    hscode,
                    description: columns[indexes.description]?.trim() ?? "",
                    parent: columns[indexes.parent]?.trim() ?? "",
                    level: columns[indexes.level]?.trim() ?? "",
                }];
            });

            hsCodeCache = records;
            return records;
        })
        .catch((error) => {
            console.error("HsCodeSearchInput: failed to load harmonized-system.csv", error);
            hsCodeCache = [];
            return [];
        })
        .finally(() => {
            hsCodeLoading = null;
        });

    return hsCodeLoading;
}

function formatSelection(record: HsCodeRecord): string {
    return `${record.hscode} - ${record.description}`;
}

function matchScore(record: HsCodeRecord, query: string): number {
    const normalizedQuery = query.trim().toLowerCase();
    const code = record.hscode.toLowerCase();
    const description = record.description.toLowerCase();
    const section = record.section.toLowerCase();

    if (code === normalizedQuery) return 100;
    if (code.startsWith(normalizedQuery)) return 90;
    if (description.startsWith(normalizedQuery)) return 70;
    if (description.includes(normalizedQuery)) return 50;
    if (section === normalizedQuery) return 30;
    if (record.parent.toLowerCase().startsWith(normalizedQuery)) return 20;
    return 0;
}

export const HsCodeSearchInput: React.FC<HsCodeSearchInputProps> = ({
    value,
    onChange,
    placeholder = "Search HS code or description",
    disabled = false,
    className = "",
}) => {
    const [records, setRecords] = useState<HsCodeRecord[]>(hsCodeCache ?? []);
    const [query, setQuery] = useState(value);
    const [results, setResults] = useState<HsCodeRecord[]>([]);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(!hsCodeCache);
    const [highlightedIndex, setHighlightedIndex] = useState(0);
    const [panelStyle, setPanelStyle] = useState<React.CSSProperties>({});
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLUListElement>(null);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        setQuery(value || "");
    }, [value]);


    useEffect(() => {
        let active = true;
        loadHsCodes().then((data) => {
            if (!active) return;
            setRecords(data);
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        const closeOnOutsideClick = (event: MouseEvent) => {
            const target = event.target as Node;
            if (
                containerRef.current &&
                !containerRef.current.contains(target) &&
                !listRef.current?.contains(target)
            ) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", closeOnOutsideClick);
        return () => document.removeEventListener("mousedown", closeOnOutsideClick);
    }, []);

    useLayoutEffect(() => {
        if (!open) return;

        const positionPanel = () => {
            const input = inputRef.current;
            if (!input) return;

            const rect = input.getBoundingClientRect();
            const viewportPadding = 12;
            const panelWidth = Math.min(720, window.innerWidth - viewportPadding * 2);
            const left = Math.min(
                Math.max(rect.left, viewportPadding),
                window.innerWidth - panelWidth - viewportPadding,
            );
            const spaceBelow = window.innerHeight - rect.bottom - viewportPadding;
            const spaceAbove = rect.top - viewportPadding;
            const openAbove = spaceBelow < 280 && spaceAbove > spaceBelow;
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

    useEffect(() => {
        const highlighted = listRef.current?.children[highlightedIndex] as HTMLElement | undefined;
        highlighted?.scrollIntoView({ block: "nearest" });
    }, [highlightedIndex]);

    const search = useCallback((nextQuery: string) => {
        if (debounceRef.current) clearTimeout(debounceRef.current);

        if (!nextQuery.trim()) {
            setResults([]);
            setOpen(false);
            return;
        }

        debounceRef.current = setTimeout(() => {
            const matches = records
                .map((record) => ({ record, score: matchScore(record, nextQuery) }))
                .filter((match) => match.score > 0)
                .sort((left, right) => right.score - left.score || left.record.hscode.localeCompare(right.record.hscode))
                .slice(0, 25)
                .map((match) => match.record);

            setResults(matches);
            setHighlightedIndex(0);
            setOpen(matches.length > 0);
        }, 120);
    }, [records]);

    const selectRecord = (record: HsCodeRecord) => {
        const selectedValue = formatSelection(record);
        setQuery(selectedValue);
        onChange(selectedValue);
        setOpen(false);
    };

    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const nextValue = event.target.value;
        setQuery(nextValue);
        onChange(nextValue);
        search(nextValue);
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
        if (!open) return;

        if (event.key === "ArrowDown") {
            event.preventDefault();
            setHighlightedIndex((index) => Math.min(index + 1, results.length - 1));
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setHighlightedIndex((index) => Math.max(index - 1, 0));
        } else if (event.key === "Enter" && results[highlightedIndex]) {
            event.preventDefault();
            selectRecord(results[highlightedIndex]);
        } else if (event.key === "Escape") {
            setOpen(false);
        }
    };

    if (disabled) {
        return <input type="text" value={value} disabled className={className} />;
    }

    return (
        <div ref={containerRef} className="relative">
            <div className="relative">
                <svg
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/70"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                >
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.35-4.35" />
                </svg>
                <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={handleChange}
                    onFocus={() => {
                        if (results.length > 0) setOpen(true);
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={loading ? "Loading HS codes..." : placeholder}
                    disabled={loading}
                    autoComplete="off"
                    spellCheck={false}
                    className={`${className} pl-8 pr-8`}
                />
                {loading ? (
                    <svg
                        className="absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted-foreground/70"
                        fill="none"
                        viewBox="0 0 24 24"
                    >
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v8z" />
                    </svg>
                ) : query ? (
                    <button
                        type="button"
                        aria-label="Clear HS code"
                        onClick={() => {
                            setQuery("");
                            onChange("");
                            setResults([]);
                            setOpen(false);
                            inputRef.current?.focus();
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-body leading-none text-muted-foreground/70 hover:text-foreground"
                    >
                        x
                    </button>
                ) : null}
            </div>

            {open && results.length > 0 && typeof document !== "undefined" && createPortal(
                <ul
                    ref={listRef}
                    role="listbox"
                    className="z-[9999] overflow-y-auto rounded-lg border border-border bg-card text-body shadow-xl"
                    style={panelStyle}
                >
                    {results.map((record, index) => {
                        const highlighted = index === highlightedIndex;
                        return (
                            <li
                                key={`${record.hscode}-${index}`}
                                role="option"
                                aria-selected={highlighted}
                                onMouseDown={() => selectRecord(record)}
                                onMouseEnter={() => setHighlightedIndex(index)}
                                className={`cursor-pointer border-b border-border px-3 py-2.5 transition-colors last:border-0 ${
                                    highlighted ? "bg-primary text-primary-foreground" : "hover:bg-blue-50"
                                }`}
                            >
                                <div className="flex items-start gap-3">
                                    <span className={`shrink-0 rounded px-2 py-1 text-caption font-bold tracking-wide ${
                                        highlighted ? "bg-card/20 text-primary-foreground" : "bg-primary text-primary-foreground"
                                    }`}>
                                        {record.hscode}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className={`text-caption font-semibold leading-5 ${
                                            highlighted ? "text-primary-foreground" : "text-foreground"
                                        }`}>
                                            {record.description}
                                        </p>
                                        <div className={`mt-1 flex flex-wrap gap-x-4 gap-y-1 text-caption ${
                                            highlighted ? "text-primary-foreground/75" : "text-muted-foreground"
                                        }`}>
                                            <span><strong>Section:</strong> {record.section || "-"}</span>
                                            <span><strong>Parent:</strong> {record.parent || "-"}</span>
                                            <span><strong>Level:</strong> {record.level || "-"}</span>
                                        </div>
                                    </div>
                                </div>
                            </li>
                        );
                    })}
                    <li className="sticky bottom-0 border-t border-border bg-muted px-3 py-1.5 text-caption text-muted-foreground">
                        {records.length.toLocaleString()} HS records loaded. Showing top {results.length} matches.
                    </li>
                </ul>,
                document.body,
            )}
        </div>
    );
};

export default HsCodeSearchInput;

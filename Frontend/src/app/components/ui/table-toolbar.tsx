"use client";

import * as React from "react";
import { Search, SlidersHorizontal, Layers, X } from "lucide-react";

import { cn } from "./utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

/**
 * One toolbar for every data table: a bordered search box (no focus or
 * hover highlight), a Filter popover whose fields the page defines (each
 * table has its own), and an optional Group-by control that shows the
 * current grouping as a pill.
 * Sizing is deliberately tight so the bar never looks oversized.
 */

export type ToolbarOption = { value: string; label: string; dot?: string };

export type ToolbarFilterField =
  | {
      id: string;
      label: string;
      kind: "select";
      options: ToolbarOption[];
      value: string;
      onChange: (v: string) => void;
    }
  | {
      id: string;
      label: string;
      kind: "checklist";
      options: ToolbarOption[];
      value: string[];
      onChange: (v: string[]) => void;
    };

export interface TableToolbarProps {
  search: string;
  onSearch: (v: string) => void;
  searchPlaceholder?: string;
  filterFields?: ToolbarFilterField[];
  /** Fully custom filter-popover body; replaces `filterFields` when given. */
  filterContent?: React.ReactNode;
  /** Count shown next to "Filter" and used to enable "Clear". */
  activeFilterCount?: number;
  onClearFilters?: () => void;
  group?: {
    value: string;
    onChange: (v: string) => void;
    /** First option is treated as "no grouping". */
    options: ToolbarOption[];
  };
  /** Trailing controls (a "New" button, view switch, ...). */
  children?: React.ReactNode;
  className?: string;
}

function FilterField({ field }: { field: ToolbarFilterField }) {
  return (
    <div>
      <div className="mb-1.5 text-overline text-muted-foreground">{field.label}</div>
      {field.kind === "select" ? (
        <select
          value={field.value}
          onChange={(e) => field.onChange(e.target.value)}
          className="h-8 w-full rounded-field border border-input bg-input-background px-2 text-caption outline-none"
        >
          {field.options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      ) : (
        <div className="grid grid-cols-2 gap-x-2 gap-y-1">
          {field.options.map((o) => {
            const on = field.value.includes(o.value);
            return (
              <label key={o.value} className="flex items-center gap-1.5 text-caption">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) =>
                    field.onChange(
                      e.target.checked
                        ? [...field.value, o.value]
                        : field.value.filter((x) => x !== o.value),
                    )
                  }
                />
                {o.dot && <span className={cn("size-1.5 shrink-0 rounded-full", o.dot)} />}
                {o.label}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function TableToolbar({
  search,
  onSearch,
  searchPlaceholder = "Search",
  filterFields = [],
  filterContent,
  activeFilterCount = 0,
  onClearFilters,
  group,
  children,
  className,
}: TableToolbarProps) {
  const hasFilter = filterContent != null || filterFields.length > 0;
  const grouped = group && group.value !== group.options[0]?.value;
  const groupLabel = group?.options.find((o) => o.value === group.value)?.label;

  return (
    <div data-slot="table-toolbar" className={cn("flex flex-wrap items-center gap-x-3 gap-y-2", className)}>
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
        <input
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder={searchPlaceholder}
          className="h-8 w-64 max-w-full rounded-field border border-input bg-input-background pl-8 pr-2.5 text-caption text-foreground outline-none placeholder:text-muted-foreground focus:border-input"
        />
      </div>

      {hasFilter && (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-field px-1.5 text-overline font-medium normal-case tracking-normal transition-fast hover:bg-muted",
                activeFilterCount > 0 ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <SlidersHorizontal className="size-3.5" />
              Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="max-h-[70vh] w-64 space-y-3 overflow-y-auto p-3">
            {filterContent ?? filterFields.map((f) => <FilterField key={f.id} field={f} />)}
            {!filterContent && activeFilterCount > 0 && onClearFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="text-caption text-primary hover:underline"
              >
                Clear all filters
              </button>
            )}
          </PopoverContent>
        </Popover>
      )}

      {group && (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                "inline-flex h-7 items-center gap-1 text-overline font-medium normal-case tracking-normal transition-fast",
                grouped
                  ? "rounded-full bg-primary/10 px-2.5 text-primary"
                  : "rounded-field px-1.5 text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Layers className="size-3.5" />
              {grouped ? `Group: ${groupLabel}` : "Group"}
              {grouped && (
                <span
                  role="button"
                  tabIndex={-1}
                  aria-label="Clear grouping"
                  onClick={(e) => { e.stopPropagation(); group.onChange(group.options[0].value); }}
                  className="-mr-1 ml-0.5 rounded-full p-0.5 hover:bg-primary/15"
                >
                  <X className="size-3" />
                </span>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-44 p-1">
            {group.options.map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => group.onChange(o.value)}
                className={cn(
                  "block w-full rounded-field px-2.5 py-1.5 text-left text-caption transition-fast",
                  group.value === o.value
                    ? "bg-primary/10 font-medium text-primary"
                    : "text-foreground hover:bg-muted",
                )}
              >
                {o.label}
              </button>
            ))}
          </PopoverContent>
        </Popover>
      )}

      {children && <div className="ml-auto flex items-center gap-2">{children}</div>}
    </div>
  );
}

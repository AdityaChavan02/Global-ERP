"use client";

import * as React from "react";
import { cn } from "./utils";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "./table";
import { RowActions, type RowAction } from "./row-actions";
import { Combobox } from "./combobox";

/**
 * F0.1 shared table / list.
 *
 * One editable-cell contract for the whole product: click a cell -> bare
 * input/select, no border, no fill; blur or Enter commits; Escape cancels.
 * The commit is optimistic (the row updates immediately) and reverts if
 * `onCellCommit` rejects. `onCellCommit` is expected to call the entity's
 * real PATCH/PUT endpoint - the audit-log row (F0.5) is written there
 * (see `employeeController.updateEmployee` -> `AuditService.logAction` for
 * the reference pattern), not by this component.
 */

export type ColumnAlign = "left" | "right" | "center";

export interface EditableConfig<T> {
  /** "select" is a bare native dropdown; "combobox" is a searchable
   * dropdown (search box at the top) - use it for anything backed by a
   * known list (projects, employees, departments, ...). */
  type: "text" | "number" | "date" | "select" | "combobox";
  /** Reads the raw value this cell edits. Defaults to `row[column.key]`. */
  getValue?: (row: T) => string | number | null | undefined;
  options?: { value: string; label: string }[] | ((row: T) => { value: string; label: string }[]);
  /** combobox only: let the user type a value that is not in the list. */
  allowCreate?: boolean;
  /** Raw input string -> the value handed to onCellCommit. Default: identity, Number() for "number". */
  parse?: (raw: string) => unknown;
  /** Value -> display string when not editing. Default: String(value), or the matching option label for "select". */
  format?: (value: unknown) => string;
  placeholder?: string;
}

export interface DataTableColumn<T> {
  key: string;
  header: string;
  width?: string;
  align?: ColumnAlign;
  render?: (row: T) => React.ReactNode;
  editable?: EditableConfig<T>;
  headerClassName?: string;
  cellClassName?: string;
}

export interface DataTableGroupBy<T> {
  key: (row: T) => string;
  label?: (groupKey: string, rows: T[]) => React.ReactNode;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Required for any editable column. Throwing / rejecting reverts the optimistic edit. */
  onCellCommit?: (row: T, columnKey: string, value: unknown) => Promise<void> | void;
  groupBy?: DataTableGroupBy<T>;
  getRowActions?: (row: T) => RowAction[];
  onRowClick?: (row: T) => void;
  loading?: boolean;
  emptyMessage?: React.ReactNode;
  className?: string;
  rowClassName?: (row: T) => string | undefined;
}

function alignClass(align?: ColumnAlign) {
  if (align === "right") return "text-right";
  if (align === "center") return "text-center";
  return undefined;
}

function readRaw<T>(column: DataTableColumn<T>, row: T): unknown {
  if (column.editable?.getValue) return column.editable.getValue(row);
  return (row as Record<string, unknown>)[column.key];
}

/** rowKey -> columnKey -> optimistic value, for cells with a commit in flight
 * or that just failed. Kept separate from `rows` (owned by the caller) so no
 * effect is needed to keep a local clone in sync with it. */
type Overrides = Record<string, Record<string, unknown>>;

function effectiveRaw<T>(column: DataTableColumn<T>, row: T, rk: string, overrides: Overrides): unknown {
  const override = overrides[rk];
  if (override && column.key in override) return override[column.key];
  return readRaw(column, row);
}

function displayValue<T>(column: DataTableColumn<T>, row: T, raw: unknown): React.ReactNode {
  if (column.render) return column.render(row);
  if (raw === null || raw === undefined || raw === "") {
    return <span className="text-muted-foreground">-</span>;
  }
  if (column.editable?.format) return column.editable.format(raw);
  if (column.editable?.type === "select" || column.editable?.type === "combobox") {
    const opts = typeof column.editable.options === "function" ? column.editable.options(row) : column.editable.options;
    return opts?.find((o) => o.value === String(raw))?.label ?? String(raw);
  }
  return String(raw);
}

interface EditableFieldProps<T> {
  column: DataTableColumn<T>;
  row: T;
  draft: string;
  onDraftChange: (value: string) => void;
  onCommit: (raw: string) => void;
  onCancel: () => void;
}

function EditableField<T>({ column, row, draft, onDraftChange, onCommit, onCancel }: EditableFieldProps<T>) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const selectRef = React.useRef<HTMLSelectElement>(null);
  const editable = column.editable!;

  React.useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    } else if (selectRef.current) {
      selectRef.current.focus();
    }
  }, []);

  const shared = "w-full min-w-0 bg-transparent border-none outline-none p-0 text-body focus:ring-0 focus-visible:ring-0";

  if (editable.type === "combobox") {
    const opts = typeof editable.options === "function" ? editable.options(row) : (editable.options ?? []);
    return (
      <Combobox
        value={draft}
        onChange={(v) => {
          onDraftChange(v);
          onCommit(v);
        }}
        options={opts.map((o) => ({ value: o.value, label: o.label }))}
        allowCreate={editable.allowCreate}
        defaultOpen
        onClose={onCancel}
        className="h-7 border-0 bg-transparent px-0 shadow-none"
        placeholder={editable.placeholder ?? "-"}
      />
    );
  }

  if (editable.type === "select") {
    const opts = typeof editable.options === "function" ? editable.options(row) : (editable.options ?? []);
    return (
      <select
        ref={selectRef}
        className={cn(shared, "cursor-pointer appearance-none")}
        value={draft}
        onChange={(e) => {
          onDraftChange(e.target.value);
          onCommit(e.target.value);
        }}
        onBlur={onCancel}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
        }}
      >
        <option value="">-</option>
        {opts.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }

  return (
    <input
      ref={inputRef}
      type={editable.type === "number" ? "number" : editable.type === "date" ? "date" : "text"}
      className={shared}
      value={draft}
      placeholder={editable.placeholder}
      onChange={(e) => onDraftChange(e.target.value)}
      onBlur={() => onCommit(draft)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          onCommit(draft);
        }
        if (e.key === "Escape") {
          e.preventDefault();
          onCancel();
        }
      }}
    />
  );
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onCellCommit,
  groupBy,
  getRowActions,
  onRowClick,
  loading,
  emptyMessage = "No records.",
  className,
  rowClassName,
}: DataTableProps<T>) {
  const [overrides, setOverrides] = React.useState<Overrides>({});
  const [editing, setEditing] = React.useState<{ row: string; col: string } | null>(null);
  const [draft, setDraft] = React.useState("");
  const [saving, setSaving] = React.useState<{ row: string; col: string } | null>(null);
  const [errored, setErrored] = React.useState<{ row: string; col: string } | null>(null);

  const setOverride = (rk: string, colKey: string, value: unknown) =>
    setOverrides((prev) => ({ ...prev, [rk]: { ...prev[rk], [colKey]: value } }));

  const clearOverride = (rk: string, colKey: string) =>
    setOverrides((prev) => {
      if (!prev[rk] || !(colKey in prev[rk])) return prev;
      const rest = { ...prev[rk] };
      delete rest[colKey];
      return { ...prev, [rk]: rest };
    });

  const commit = React.useCallback(
    async (row: T, column: DataTableColumn<T>, rawValue: string) => {
      setEditing(null);
      if (!onCellCommit) return;
      const rk = rowKey(row);
      const cellKey = { row: rk, col: column.key };
      const parsed = column.editable?.parse
        ? column.editable.parse(rawValue)
        : column.editable?.type === "number"
          ? rawValue === ""
            ? null
            : Number(rawValue)
          : rawValue === ""
            ? null
            : rawValue;

      setOverride(rk, column.key, parsed);
      setSaving(cellKey);
      setErrored(null);
      try {
        await onCellCommit(row, column.key, parsed);
      } catch {
        clearOverride(rk, column.key);
        setErrored(cellKey);
        setTimeout(() => {
          setErrored((e) => (e && e.row === cellKey.row && e.col === cellKey.col ? null : e));
        }, 2500);
      } finally {
        setSaving((s) => (s && s.row === cellKey.row && s.col === cellKey.col ? null : s));
      }
    },
    [onCellCommit, rowKey],
  );

  const colSpan = columns.length + (getRowActions ? 1 : 0);

  const renderRow = (row: T) => {
    const rk = rowKey(row);
    const actions = getRowActions?.(row);
    return (
      <TableRow
        key={rk}
        className={cn(onRowClick && "cursor-pointer", rowClassName?.(row))}
        onClick={() => onRowClick?.(row)}
      >
        {columns.map((column) => {
          const isEditing = editing?.row === rk && editing.col === column.key;
          const isSaving = saving?.row === rk && saving.col === column.key;
          const isErrored = errored?.row === rk && errored.col === column.key;
          const raw = effectiveRaw(column, row, rk, overrides);
          return (
            <TableCell
              key={column.key}
              className={cn(
                alignClass(column.align),
                column.cellClassName,
                // The active cell - not the row - is what lights up.
                isEditing && "bg-primary/5 ring-1 ring-inset ring-primary/40",
              )}
            >
              {isEditing && column.editable ? (
                <EditableField
                  column={column}
                  row={row}
                  draft={draft}
                  onDraftChange={setDraft}
                  onCommit={(rawValue) => commit(row, column, rawValue)}
                  onCancel={() => setEditing(null)}
                />
              ) : column.editable ? (
                <button
                  type="button"
                  className={cn(
                    "-mx-1.5 -my-1 w-[calc(100%+0.75rem)] min-w-0 rounded-sm border-none bg-transparent px-1.5 py-1 text-left",
                    "hover:bg-primary/[0.05] focus-visible:bg-primary/[0.05] focus-visible:outline-none transition-colors cursor-text",
                    isSaving && "opacity-60",
                    isErrored && "text-crit ring-1 ring-crit/40",
                  )}
                  title="Click to edit"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDraft(raw === null || raw === undefined ? "" : String(raw));
                    setEditing({ row: rk, col: column.key });
                  }}
                >
                  {displayValue(column, row, raw)}
                </button>
              ) : (
                displayValue(column, row, raw)
              )}
            </TableCell>
          );
        })}
        {getRowActions && (
          <TableCell className="w-px">{actions && actions.length > 0 && <RowActions actions={actions} />}</TableCell>
        )}
      </TableRow>
    );
  };

  const groups = React.useMemo(() => {
    if (!groupBy) return null;
    const map = new Map<string, T[]>();
    for (const row of rows) {
      const k = groupBy.key(row);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(row);
    }
    return map;
  }, [rows, groupBy]);

  return (
    <Table className={className}>
      <TableHeader>
        <TableRow>
          {columns.map((column) => (
            <TableHead
              key={column.key}
              style={column.width ? { width: column.width } : undefined}
              className={cn("whitespace-nowrap", alignClass(column.align), column.headerClassName)}
            >
              {column.header}
            </TableHead>
          ))}
          {getRowActions && <TableHead className="w-px" aria-hidden />}
        </TableRow>
      </TableHeader>
      <TableBody>
        {loading && (
          <TableRow>
            <TableCell colSpan={colSpan} className="py-8 text-center text-muted-foreground">
              Loading...
            </TableCell>
          </TableRow>
        )}
        {!loading && rows.length === 0 && (
          <TableRow>
            <TableCell colSpan={colSpan} className="py-8 text-center text-muted-foreground">
              {emptyMessage}
            </TableCell>
          </TableRow>
        )}
        {!loading && groups
          ? Array.from(groups.entries()).map(([key, groupRows]) => (
              <React.Fragment key={key}>
                <TableRow className="bg-table-header hover:bg-table-header">
                  <TableCell colSpan={colSpan} className="py-2 text-label font-semibold">
                    {groupBy!.label ? groupBy!.label(key, groupRows) : key}{" "}
                    <span className="font-normal text-muted-foreground">({groupRows.length})</span>
                  </TableCell>
                </TableRow>
                {groupRows.map(renderRow)}
              </React.Fragment>
            ))
          : !loading && rows.map(renderRow)}
      </TableBody>
    </Table>
  );
}

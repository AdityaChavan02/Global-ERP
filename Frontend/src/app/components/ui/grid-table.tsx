import { renderCell } from "./cell";
import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import {
  useReactTable, getCoreRowModel, getSortedRowModel, flexRender,
  type ColumnDef, type SortingState, type VisibilityState, type Row, type RowSelectionState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { Checkbox } from "./checkbox";

/**
 * The product's one table: a rounded, outlined card holding a quiet header row, soft row dividers, click-to-sort headers,
 * a Columns menu (remembered per `storageKey`) and a sticky header. Built on TanStack Table, which does the logic only;
 * the look is ours. Paging stays with the caller (pass the current page as `data`, put a footer in `footer`).
 *
 * A column opts out of sorting with `enableSorting: false` and out of the Columns menu with `enableHiding: false`;
 * a title for the menu comes from `meta: { label }` when the header is not plain text.
 */
export interface GridTableProps<T> {
  data: T[];
  columns: ColumnDef<T, any>[];
  getRowId?: (row: T, index: number) => string;
  loading?: boolean;
  loadingText?: string;
  emptyText?: ReactNode;
  onRowClick?: (row: T) => void;
  /** Remembers which columns the person hid. */
  storageKey?: string;
  /** Anything shown above the table inside the card, e.g. a toolbar. */
  toolbar?: ReactNode;
  /** Shown under the rows inside the card, e.g. the pager. */
  footer?: ReactNode;
  className?: string;
  /** Adds a tick box column. `selected` holds row ids (from getRowId); the caller keeps it, so it survives data refreshes. */
  selectable?: boolean;
  selected?: string[];
  onSelectedChange?: (ids: string[]) => void;
}

const labelOf = (c: { id: string; columnDef: ColumnDef<any, any> }) =>
  (c.columnDef.meta as { label?: string } | undefined)?.label ?? (typeof c.columnDef.header === "string" ? c.columnDef.header : c.id);

function ColumnsMenu({ columns }: { columns: { id: string; getIsVisible: () => boolean; toggleVisibility: (v: boolean) => void; label: string }[] }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="text-caption font-medium text-muted-foreground hover:text-foreground">Columns</button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 space-y-1 p-2">
        {columns.map((c) => (
          <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-field px-2 py-1.5 text-body hover:bg-accent">
            <Checkbox checked={c.getIsVisible()} onCheckedChange={(v) => c.toggleVisibility(v === true)} />
            {c.label}
          </label>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/**
 * One body row. It is redrawn only when its own record, its place, its tick or the columns change - so when a refresh
 * brings back one changed record, only that row is touched and the rest of the table stays as it was.
 */
const BodyRow = memo(function BodyRow({ row, columns, onClick }: { row: Row<any>; columns: unknown; onClick?: (r: any) => void }) {
  void columns;
  return (
    <tr onClick={onClick ? (e) => { if (!(e.target as HTMLElement).closest("input,select,textarea,button,a,label,[role=combobox],[role=menuitem],[role=checkbox]")) onClick(row.original); } : undefined} className={`group ${onClick ? "cursor-pointer" : ""} hover:bg-muted/60`}>
      {row.getVisibleCells().map((cell) => (
        <td key={cell.id} className="border-b border-border px-4 py-3 text-foreground group-last:[&]:border-b-0">
          {renderCell(cell.column.columnDef.cell, cell.getContext())}
        </td>
      ))}
    </tr>
  );
}, (a, b) => a.row.original === b.row.original && a.row.id === b.row.id && a.row.index === b.row.index && a.columns === b.columns
  && a.row.getIsSelected() === b.row.getIsSelected() && a.row.getVisibleCells().length === b.row.getVisibleCells().length && !!a.onClick === !!b.onClick);

export function GridTable<T>({ data, columns, getRowId, loading, loadingText = "Loading...", emptyText = "Nothing to show.", onRowClick, storageKey, toolbar, footer, className, selectable, selected, onSelectedChange }: GridTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [hidden, setHidden] = useState<VisibilityState>(() => {
    try { return storageKey ? JSON.parse(localStorage.getItem(`datatable.${storageKey}`) ?? "{}") : {}; } catch { return {}; }
  });
  useEffect(() => {
    if (!storageKey) return;
    try { localStorage.setItem(`datatable.${storageKey}`, JSON.stringify(hidden)); } catch { /* private mode */ }
  }, [hidden, storageKey]);

  const selection: RowSelectionState = Object.fromEntries((selected ?? []).map((id) => [id, true]));
  const tickColumn: ColumnDef<T, any> = {
    id: "__select", enableSorting: false, enableHiding: false,
    header: ({ table: t }) => (
      <Checkbox aria-label="Select all" checked={t.getIsAllRowsSelected() ? true : t.getIsSomeRowsSelected() ? "indeterminate" : false} onCheckedChange={(v) => t.toggleAllRowsSelected(v === true)} />
    ),
    cell: ({ row }) => <span onClick={(e) => e.stopPropagation()}><Checkbox aria-label="Select row" checked={row.getIsSelected()} onCheckedChange={(v) => row.toggleSelected(v === true)} /></span>,
  };
  const table = useReactTable({
    // No paging here, so nothing to reset. With the reset on, a fresh data list on a redraw redraws again, for ever.
    autoResetAll: false,
    data, columns: selectable ? [tickColumn, ...columns] : columns, getRowId,
    enableRowSelection: !!selectable,
    state: { sorting, columnVisibility: hidden, rowSelection: selection },
    onRowSelectionChange: (u) => {
      const next = typeof u === "function" ? u(selection) : u;
      onSelectedChange?.(Object.keys(next).filter((k) => next[k]));
    },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setHidden,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const hideable = table.getAllLeafColumns().filter((c) => c.getCanHide());
  const rows = table.getRowModel().rows;
  // Rows read these from a ref, so a new inline onRowClick does not redraw every row.
  const latestClick = useRef(onRowClick);
  latestClick.current = onRowClick;
  const clickRef = onRowClick ? (r: any) => latestClick.current?.(r) : undefined;
  // Changes when the columns, or which of them are shown, change.
  const bodyKey = columns;
  const span = table.getVisibleLeafColumns().length || 1;

  return (
    <div className={`flex min-w-0 flex-col overflow-hidden rounded-card border border-border bg-card ${className ?? ""}`}>
      {toolbar && <div className="border-b border-border px-3 py-2">{toolbar}</div>}
      <div className="min-w-0 max-h-[calc(100dvh-7rem)] flex-1 overflow-auto">
        <table className="w-full border-separate border-spacing-0 text-body">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  const sortable = h.column.getCanSort();
                  const dir = h.column.getIsSorted();
                  return (
                    <th key={h.id} scope="col" aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined}
                      className="sticky top-0 z-10 border-b border-border bg-muted px-4 py-3 text-left text-caption font-medium text-muted-foreground">
                      {h.isPlaceholder ? null : (h.column.columnDef.meta as { columnsMenu?: boolean } | undefined)?.columnsMenu && hideable.length > 1 ? (
                        <div className="flex justify-end"><ColumnsMenu columns={hideable.map((c) => ({ id: c.id, getIsVisible: c.getIsVisible, toggleVisibility: c.toggleVisibility, label: labelOf(c) }))} /></div>
                      ) : sortable ? (
                        <button type="button" onClick={h.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 hover:text-foreground">
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {dir === "asc" ? <ArrowUp className="h-3.5 w-3.5" /> : dir === "desc" ? <ArrowDown className="h-3.5 w-3.5" /> : <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />}
                        </button>
                      ) : flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {loading && data.length === 0 ? (
              <tr><td colSpan={span} className="px-4 py-10 text-center text-body text-muted-foreground">{loadingText}</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={span} className="px-4 py-10 text-center text-body text-muted-foreground">{emptyText}</td></tr>
            ) : rows.map((row: Row<T>) => (
              <BodyRow key={row.id} row={row} columns={bodyKey} onClick={clickRef} />
            ))}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}

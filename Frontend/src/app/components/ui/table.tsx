"use client";

import { renderCell } from "./cell";
import * as React from "react";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useReactTable, getCoreRowModel, getSortedRowModel, type ColumnDef, type SortingState } from "@tanstack/react-table";

import { cn } from "./utils";

type El = React.ReactElement<any>;
const isEl = (n: unknown): n is El => React.isValidElement(n);
/** Children as a flat list of elements, looking through fragments and mapped arrays. */
const flat = (n: React.ReactNode): El[] =>
  React.Children.toArray(n).flatMap((c) => (isEl(c) ? (c.type === React.Fragment ? flat((c.props as { children?: React.ReactNode }).children) : [c]) : []));
const textOf = (n: React.ReactNode): string =>
  typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(textOf).join("") : isEl(n) ? textOf((n.props as { children?: React.ReactNode }).children) : "";

const DATE = /^(\d{2})\/(\d{2})\/(\d{4})/;
const sortKey = (v: string): number | string => {
  const d = DATE.exec(v.trim());
  if (d) return Number(`${d[3]}${d[2]}${d[1]}`);
  const n = parseFloat(v.replace(/[₹,\s]/g, ""));
  return /\d/.test(v) && Number.isFinite(n) && /^[₹\s\d.,+-]+/.test(v.trim()) ? n : v.toLowerCase();
};
const sortingFn = (a: any, b: any, id: string) => {
  const x = sortKey(String(a.getValue(id))), y = sortKey(String(b.getValue(id)));
  if (typeof x === "number" && typeof y === "number") return x - y;
  return String(x).localeCompare(String(y), undefined, { numeric: true });
};

interface BodyRow { row: El; cells: El[]; text: string[] }

/**
 * The product's table. It keeps the familiar Table / TableRow / TableCell markup, but a plain table (one header row, body
 * rows with one cell for each heading) is run by TanStack Table: click a heading to sort. Anything more unusual - grouped
 * rows, spanning cells, detail rows - is drawn exactly as written, so nothing breaks.
 */
function Table({ className, children, ...props }: React.ComponentProps<"table">) {
  const kids = flat(children);
  const header = kids.find((k) => k.type === TableHeader);
  const body = kids.find((k) => k.type === TableBody);
  const rest = kids.filter((k) => k !== header && k !== body);

  let heads: El[] = [];
  let rows: BodyRow[] = [];
  let ok = !!header && !!body;
  if (ok) {
    const hr = flat(header!.props.children).filter((k) => k.type === TableRow);
    heads = hr.length === 1 ? flat(hr[0].props.children) : [];
    ok = hr.length === 1 && heads.length > 0 && heads.every((h) => h.type === TableHead && !h.props.colSpan && !h.props.rowSpan);
    if (ok) {
      const raw = flat(body!.props.children);
      ok = raw.length > 0 && raw.every((r) => r.type === TableRow);
      if (ok) {
        rows = raw.map((r) => ({ row: r, cells: flat(r.props.children), text: [] as string[] }));
        ok = rows.every((r) => r.cells.length === heads.length && r.cells.every((c) => c.type === TableCell && !c.props.colSpan && !c.props.rowSpan));
        if (ok) rows.forEach((r) => { r.text = r.cells.map((c) => textOf(c.props.children)); });
      }
    }
  }

  const [sorting, setSorting] = React.useState<SortingState>([]);
  const latest = React.useRef({ heads, rows });
  latest.current = { heads, rows };
  const sortable = heads.map((h) => textOf(h.props.children).trim() !== "");
  const columns = React.useMemo<ColumnDef<BodyRow, any>[]>(
    () => sortable.map((canSort, i) => ({
      id: String(i),
      accessorFn: (r: BodyRow) => r.text[i],
      header: () => null,
      cell: ({ row }) => row.original.cells[i],
      enableSorting: canSort,
      sortingFn,
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sortable.join("|")],
  );
  const grid = useReactTable({
    // No paging here, so nothing to reset. With the reset on, a fresh data list on a redraw redraws again, for ever.
    autoResetAll: false,
    data: ok ? rows : [],
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId: (r, i) => String(r.row.key ?? i),
  });

  const wrap = (inner: React.ReactNode) => (
    <div data-slot="table-container" className="relative w-full min-w-0 max-w-full max-h-[calc(100dvh-7rem)] overflow-auto">
      <table data-slot="table" className={cn("w-full caption-bottom text-sm", className)} {...props}>{inner}</table>
    </div>
  );
  if (!ok) return wrap(children);

  const headCells = heads.map((h, i) => {
    const col = grid.getColumn(String(i))!;
    const dir = col.getIsSorted();
    const can = col.getCanSort();
    return React.cloneElement(
      h,
      {
        key: i,
        "aria-sort": dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined,
        onClick: can ? col.getToggleSortingHandler() : h.props.onClick,
        className: cn(h.props.className, can && "cursor-pointer select-none hover:text-foreground"),
      },
      <span className="inline-flex items-center gap-1">
        {h.props.children}
        {can && (dir === "asc" ? <ArrowUp className="h-3.5 w-3.5" aria-hidden /> : dir === "desc" ? <ArrowDown className="h-3.5 w-3.5" aria-hidden /> : <ArrowUpDown className="h-3.5 w-3.5 opacity-30" aria-hidden />)}
      </span>,
    );
  });
  const headRow = React.cloneElement(flat(header!.props.children).find((k) => k.type === TableRow)!, {}, headCells);
  const bodyRows = grid.getRowModel().rows.map((r) =>
    React.cloneElement(r.original.row, { key: r.id }, r.getVisibleCells().map((c) => <React.Fragment key={c.id}>{renderCell(c.column.columnDef.cell, c.getContext())}</React.Fragment>)),
  );
  return wrap(
    <>
      {React.cloneElement(header!, {}, headRow)}
      {React.cloneElement(body!, {}, bodyRows)}
      {rest}
    </>,
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("bg-table-header [&_tr]:border-b [&_tr:hover]:bg-table-header", className)}
      {...props}
    />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  );
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "bg-muted/50 border-t font-medium [&>tr]:last:border-b-0",
        className,
      )}
      {...props}
    />
  );
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "hover:bg-muted/40 data-[state=selected]:bg-muted border-b transition-colors",
        className,
      )}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        // Header treatment (size / weight / colour) is the product-wide
        // `table thead th` rule in aesthetic.css - a quiet medium caption.
        // Here we only own layout.
        "sticky top-0 z-10 bg-table-header shadow-[0_1px_0_var(--border)] text-muted-foreground h-11 px-4 text-left align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        className,
      )}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "px-4 py-3 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        className,
      )}
      {...props}
    />
  );
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("text-muted-foreground mt-4 text-sm", className)}
      {...props}
    />
  );
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
};

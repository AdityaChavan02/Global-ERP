import { csvField, escapeHtml } from "@/app/utils/safeExport";
import { useState } from "react";
import { MoreVertical, Printer, FileSpreadsheet, FileText, FileType2, FileDown } from "lucide-react";

import { cn } from "./ui/utils";
import { COMPANY_INFO } from "../lib/docTemplates/companyInfo";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

interface TableData {
  headers: string[];
  rows: string[][];
}

interface TableExportMenuProps {
  tableData: TableData;
  title?: string;
  /** Extra classes for the kebab trigger button. */
  className?: string;
}


const formatCellData = (cellData: any) => {
  if (typeof cellData !== "string") return cellData;
  const str = cellData.trim();
  if ((str.startsWith("[") && str.endsWith("]")) || (str.startsWith("{") && str.endsWith("}"))) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        if (parsed.length === 0) return "N/A";
        return parsed.map((item) => {
          if (typeof item === "object" && item !== null) {
            return Object.entries(item)
              .map(([k, v]) => `${k.charAt(0).toUpperCase() + k.slice(1)}: ${v}`)
              .join(" | ");
          }
          return String(item);
        }).join("\n");
      } else if (typeof parsed === "object" && parsed !== null) {
        return Object.entries(parsed)
          .map(([k, v]) => `${k.charAt(0).toUpperCase() + k.slice(1)}: ${v}`)
          .join(" | ");
      }
    } catch (e) {
      return cellData;
    }
  }
  return cellData;
};

export default function TableExportMenu({ tableData, title = "Export", className }: TableExportMenuProps) {
  const [exporting, setExporting] = useState<string | null>(null);
  // The dropdown-menu primitive owns its open state and closes on select, so
  // the handlers' setOpen(false) calls are harmless no-ops via this stub.
  const [, setOpen] = useState(false);

  // ── CSV ────────────────────────────────────────────────────────────────────
  const handleCsv = () => {
    setExporting("csv");
    const isTransposed = tableData.rows.length === 1;
    const escape = (val: string) => csvField(val);
    const csvRows = isTransposed
      ? tableData.headers.map((h, i) => [h, formatCellData(tableData.rows[0][i])].map(escape).join(","))
      : [
          tableData.headers.map(escape).join(","),
          ...tableData.rows.map((row) => row.map(formatCellData).map(escape).join(",")),
        ];
    // Lead with a UTF-8 BOM so Excel opens non-ASCII correctly.
    const blob = new Blob(["﻿" + csvRows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/\s+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setTimeout(() => setExporting(null), 1000);
  };

  // ── Print ──────────────────────────────────────────────────────────────────
  const handlePrint = () => {
    setOpen(false);
    const isTransposed = tableData.rows.length === 1;
    const tableContent = isTransposed
      ? `<tbody>${tableData.headers.map((h, i) => `<tr><th style="width: 33%; background-color: #010073; color: white;">${escapeHtml(h)}</th><td>${escapeHtml(formatCellData(tableData.rows[0][i]))}</td></tr>`).join("")}</tbody>`
      : `<thead><tr>${tableData.headers.map(h => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead>
         <tbody>${tableData.rows.map(row => `<tr>${row.map(cell => formatCellData(cell)).map(cell => `<td>${escapeHtml(formatCellData(cell))}</td>`).join("")}</tr>`).join("")}</tbody>`;

    const tableHtml = `
      <html>
        <head>
          <title>${escapeHtml(title)}</title>
          <style>
            body { font-family: Arial, Helvetica, sans-serif; padding: 24px; color: #111; }
            h2 { color: #010073; margin-bottom: 16px; font-size: 16px; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            thead tr { background-color: #010073; color: #fff; }
            thead th { padding: 10px 12px; text-align: left; font-weight: 600; white-space: nowrap; }
            tbody tr:nth-child(even) { background-color: #f9fafb; }
            tbody tr:nth-child(odd) { background-color: #ffffff; }
            tbody td, tbody th { padding: 9px 12px; border-top: 1px solid #e5e7eb; color: #374151; text-align: left; }
            tbody th { font-weight: 600; }
            tbody td:first-child { ${!isTransposed ? "font-weight: 600; color: #111;" : ""} }
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>
          <h2>${escapeHtml(title)}</h2>
          <table>
            ${tableContent}
          </table>
        </body>
      </html>
    `;
    const win = window.open("", "_blank");
    if (win) {
      win.document.write(tableHtml);
      win.document.close();
      win.focus();
      setTimeout(() => { win.print(); }, 500);
    }
  };

  // ── Excel (CSV → .xlsx via SheetJS-style CSV) ──────────────────────────────
  const handleExcel = () => {
    setOpen(false);
    setExporting("excel");
    const isTransposed = tableData.rows.length === 1;

    // Build CSV content
    const escape = (val: string) => csvField(val);
    const csvRows = isTransposed
      ? tableData.headers.map((h, i) => [h, formatCellData(tableData.rows[0][i])].map(escape).join(","))
      : [
          tableData.headers.map(escape).join(","),
          ...tableData.rows.map(row => row.map(formatCellData).map(escape).join(",")),
        ];
    const csvContent = csvRows.join("\n");

    const aoa = isTransposed
      ? tableData.headers.map((h, i) => [h, formatCellData(tableData.rows[0][i])])
      : [tableData.headers, ...tableData.rows];

    // Try to use SheetJS if available (loaded via CDN in the app)
    // Falls back to plain CSV with .csv extension that Excel opens natively
    try {
      // Attempt dynamic SheetJS usage
      const XLSX = (window as any).XLSX;
      if (XLSX) {
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Data");
        XLSX.writeFile(wb, `${title.replace(/\s+/g, "_")}.xlsx`);
      } else {
        throw new Error("SheetJS not available");
      }
    } catch {
      // Fallback: download as CSV (opens perfectly in Excel)
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${title.replace(/\s+/g, "_")}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }
    setTimeout(() => setExporting(null), 1000);
  };

  // ── DOCX (HTML → Word-compatible .doc) ────────────────────────────────────
  const handleDocx = () => {
    setOpen(false);
    setExporting("docx");
    const isTransposed = tableData.rows.length === 1;

    let tableHtml = "";
    if (isTransposed) {
      tableHtml = `<tbody>${tableData.headers.map((h, i) =>
        `<tr>
          <td style="padding:6pt 10pt;background:#010073;color:#ffffff;font-weight:bold;border:1pt solid #010073;width:30%;">${escapeHtml(h)}</td>
          <td style="padding:6pt 10pt;border:1pt solid #D1D5DB;">${escapeHtml(formatCellData(tableData.rows[0][i]))}</td>
        </tr>`
      ).join("")}</tbody>`;
    } else {
      const tableRows = tableData.rows.map(row =>
        `<tr>${row.map((cell, i) =>
          `<td style="padding:6pt 10pt;border:1pt solid #D1D5DB;${i === 0 ? "font-weight:bold;" : ""}">${escapeHtml(formatCellData(cell))}</td>`
        ).join("")}</tr>`
      ).join("");

      const headerCells = tableData.headers.map(h =>
        `<td style="padding:6pt 10pt;background:#010073;color:#ffffff;font-weight:bold;border:1pt solid #010073;">${escapeHtml(h)}</td>`
      ).join("");
      tableHtml = `<thead><tr>${headerCells}</tr></thead><tbody>${tableRows}</tbody>`;
    }

    const wordHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:w="urn:schemas-microsoft-com:office:word"
            xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta charset="utf-8">
          <title>${escapeHtml(title)}</title>
          <!--[if gte mso 9]>
          <xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml>
          <![endif]-->
          <style>
            body { font-family: Calibri, sans-serif; font-size: 11pt; color: #111; margin: 36pt; }
            h2 { color: #010073; font-size: 14pt; margin-bottom: 12pt; }
            table { border-collapse: collapse; width: 100%; font-size: 10pt; }
            td { white-space: pre-wrap; }
            p.footer { font-size: 8pt; color: #9CA3AF; margin-top: 24pt; }
          </style>
        </head>
        <body>
          <h2>${escapeHtml(title)}</h2>
          <table>
            ${tableHtml}
          </table>
          <p class="footer">Generated by Global-ERP · ${COMPANY_INFO.name} · ${new Date().toLocaleDateString("en-GB")}</p>
        </body>
      </html>
    `;

    const blob = new Blob([wordHtml], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/\s+/g, "_")}.doc`;
    a.click();
    URL.revokeObjectURL(url);
    setTimeout(() => setExporting(null), 1000);
  };

  // ── PDF (print-to-PDF via hidden iframe) ──────────────────────────────────
  const handlePdf = () => {
    setOpen(false);
    setExporting("pdf");
    const isTransposed = tableData.rows.length === 1;
    const tableContent = isTransposed
      ? `<tbody>${tableData.headers.map((h, i) => `<tr><th style="width: 30%; background-color: #010073; color: white;">${escapeHtml(h)}</th><td>${escapeHtml(formatCellData(tableData.rows[0][i]))}</td></tr>`).join("")}</tbody>`
      : `<thead><tr>${tableData.headers.map(h => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead>
         <tbody>${tableData.rows.map(row => `<tr>${row.map(cell => formatCellData(cell)).map(cell => `<td>${escapeHtml(formatCellData(cell))}</td>`).join("")}</tr>`).join("")}</tbody>`;

    const tableHtml = `
      <html>
        <head>
          <title>${escapeHtml(title)}</title>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { font-family: Calibri, sans-serif; padding: 32px; color: #111; font-size: 11px; }
            .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; border-bottom: 3px solid #010073; padding-bottom: 12px; }
            .brand { font-size: 22px; font-weight: 900; color: #010073; letter-spacing: 1px; }
            .brand-sub { font-size: 9px; color: #0dc74b; letter-spacing: 2px; }
            h2 { color: #010073; font-size: 14px; font-weight: 700; margin-bottom: 16px; }
            table { width: 100%; border-collapse: collapse; font-size: 10px; }
            td { white-space: pre-wrap; }
            thead tr { background: #010073; }
            thead th { color: #fff; padding: 8px 10px; text-align: left; font-weight: 600; white-space: nowrap; }
            tbody tr:nth-child(even) { background: #f9fafb; }
            tbody td, tbody th { padding: 7px 10px; border-bottom: 1px solid #E5E7EB; color: #374151; text-align: left; }
            tbody th { font-weight: 600; }
            tbody td:first-child { ${!isTransposed ? "font-weight: 600; color: #111;" : ""} }
            .footer { margin-top: 24px; font-size: 8px; color: #9CA3AF; border-top: 1px solid #E5E7EB; padding-top: 8px; display:flex; justify-content:space-between; }
            @page { margin: 16mm; size: A4 landscape; }
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <h2>${escapeHtml(title)}</h2>
              <div style="font-size:9px;color:#6B7280;">Generated: ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</div>
            </div>
            <div style="text-align:right;">
              <div class="brand">${COMPANY_INFO.name}</div>
              <div class="brand-sub">global-erp</div>
            </div>
          </div>
          <table>
            ${tableContent}
          </table>
          <div class="footer">
            <span>${COMPANY_INFO.name} · no-reply@example.com · www.example.com</span>
            <span>Total records: ${tableData.rows.length}</span>
          </div>
          <script>
            window.onload = function() {
              setTimeout(function() { window.print(); window.close(); }, 400);
            };
          </script>
        </body>
      </html>
    `;

    const win = window.open("", "_blank");
    if (win) {
      win.document.write(tableHtml);
      win.document.close();
    }
    setTimeout(() => setExporting(null), 1000);
  };

  // Real Office / Adobe brand hues, held to a faint wash behind the icon.
  const options = [
    { id: "csv", label: "CSV", icon: FileDown, tint: "16 122 87", action: handleCsv },       // spreadsheet green
    { id: "excel", label: "Excel", icon: FileSpreadsheet, tint: "16 124 65", action: handleExcel }, // Excel green
    { id: "pdf", label: "PDF", icon: FileType2, tint: "179 11 0", action: handlePdf },        // Acrobat red
    { id: "docx", label: "Word", icon: FileText, tint: "43 87 154", action: handleDocx },     // Word blue
    { id: "print", label: "Print", icon: Printer, tint: "71 85 105", action: handlePrint },   // neutral slate
  ] as const;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title="Export"
          aria-label="Export"
          className={cn(
            "inline-flex size-8 items-center justify-center rounded-field text-muted-foreground transition-fast hover:bg-muted hover:text-foreground",
            className,
          )}
        >
          <MoreVertical className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel className="text-overline text-muted-foreground">Export as</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {options.map((opt) => {
          const Icon = opt.icon;
          return (
            <DropdownMenuItem
              key={opt.id}
              disabled={exporting === opt.id}
              onSelect={(e) => { e.preventDefault(); opt.action(); }}
              className="gap-2.5"
            >
              <span
                className="flex size-6 shrink-0 items-center justify-center rounded-sm"
                style={{ backgroundColor: `rgb(${opt.tint} / 0.12)`, color: `rgb(${opt.tint})` }}
              >
                <Icon className="size-3.5" />
              </span>
              {exporting === opt.id ? "Exporting…" : opt.label}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

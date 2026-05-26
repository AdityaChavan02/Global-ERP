import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { Download, Printer, FileSpreadsheet, FileText, File, ChevronDown } from "lucide-react";

interface TableData {
  headers: string[];
  rows: string[][];
}

interface TableExportMenuProps {
  tableData: TableData;
  title?: string;
}

export default function TableExportMenu({ tableData, title = "Export" }: TableExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const updateMenuPosition = () => {
    if (!triggerRef.current) return;

    const rect = triggerRef.current.getBoundingClientRect();
    const menuWidth = 180;
    const viewportPadding = 8;
    const left = Math.min(
      Math.max(viewportPadding, rect.right - menuWidth),
      window.innerWidth - menuWidth - viewportPadding
    );

    setMenuStyle({
      position: "fixed",
      left,
      top: Math.max(viewportPadding, rect.top - 8),
      transform: "translateY(-100%)",
      width: `${menuWidth}px`,
      zIndex: 50,
    });
  };

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current && menuRef.current.contains(target)) return;
      if (panelRef.current && panelRef.current.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useLayoutEffect(() => {
    if (!open) return;

    updateMenuPosition();

    const handleReposition = () => updateMenuPosition();
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    return () => {
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [open]);

  // ── Print ──────────────────────────────────────────────────────────────────
  const handlePrint = () => {
    setOpen(false);
    const tableHtml = `
      <html>
        <head>
          <title>${title}</title>
          <style>
            body { font-family: Montserrat, sans-serif; padding: 24px; color: #111; }
            h2 { color: #010073; margin-bottom: 16px; font-size: 16px; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            thead tr { background-color: #010073; color: #fff; }
            thead th { padding: 10px 12px; text-align: left; font-weight: 600; white-space: nowrap; }
            tbody tr:nth-child(even) { background-color: #f9fafb; }
            tbody tr:nth-child(odd) { background-color: #ffffff; }
            tbody td { padding: 9px 12px; border-top: 1px solid #e5e7eb; color: #374151; }
            tbody td:first-child { font-weight: 600; color: #111; }
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>
          <h2>${title}</h2>
          <table>
            <thead><tr>${tableData.headers.map(h => `<th>${h}</th>`).join("")}</tr></thead>
            <tbody>${tableData.rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody>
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

    // Build CSV content
    const escape = (val: string) => `"${(val ?? "").replace(/"/g, '""')}"`;
    const csvRows = [
      tableData.headers.map(escape).join(","),
      ...tableData.rows.map(row => row.map(escape).join(",")),
    ];
    const csvContent = csvRows.join("\n");

    // Try to use SheetJS if available (loaded via CDN in the app)
    // Falls back to plain CSV with .csv extension that Excel opens natively
    try {
      // Attempt dynamic SheetJS usage
      const XLSX = (window as any).XLSX;
      if (XLSX) {
        const ws = XLSX.utils.aoa_to_sheet([tableData.headers, ...tableData.rows]);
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

    const tableRows = tableData.rows.map(row =>
      `<tr>${row.map((cell, i) =>
        `<td style="padding:6pt 10pt;border:1pt solid #D1D5DB;${i === 0 ? "font-weight:bold;" : ""}">${cell}</td>`
      ).join("")}</tr>`
    ).join("");

    const headerCells = tableData.headers.map(h =>
      `<td style="padding:6pt 10pt;background:#010073;color:#ffffff;font-weight:bold;border:1pt solid #010073;">${h}</td>`
    ).join("");

    const wordHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:w="urn:schemas-microsoft-com:office:word"
            xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta charset="utf-8">
          <title>${title}</title>
          <!--[if gte mso 9]>
          <xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml>
          <![endif]-->
          <style>
            body { font-family: Calibri, sans-serif; font-size: 11pt; color: #111; margin: 36pt; }
            h2 { color: #010073; font-size: 14pt; margin-bottom: 12pt; }
            table { border-collapse: collapse; width: 100%; font-size: 10pt; }
            p.footer { font-size: 8pt; color: #9CA3AF; margin-top: 24pt; }
          </style>
        </head>
        <body>
          <h2>${title}</h2>
          <table>
            <thead><tr>${headerCells}</tr></thead>
            <tbody>${tableRows}</tbody>
          </table>
          <p class="footer">Generated by Global-ERP · COMPANY · ${new Date().toLocaleDateString("en-GB")}</p>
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

    const tableHtml = `
      <html>
        <head>
          <title>${title}</title>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { font-family: Calibri, sans-serif; padding: 32px; color: #111; font-size: 11px; }
            .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; border-bottom: 3px solid #010073; padding-bottom: 12px; }
            .brand { font-size: 22px; font-weight: 900; color: #010073; letter-spacing: 1px; }
            .brand-sub { font-size: 9px; color: #0dc74b; letter-spacing: 2px; }
            h2 { color: #010073; font-size: 14px; font-weight: 700; margin-bottom: 16px; }
            table { width: 100%; border-collapse: collapse; font-size: 10px; }
            thead tr { background: #010073; }
            thead th { color: #fff; padding: 8px 10px; text-align: left; font-weight: 600; white-space: nowrap; }
            tbody tr:nth-child(even) { background: #f9fafb; }
            tbody td { padding: 7px 10px; border-bottom: 1px solid #E5E7EB; color: #374151; }
            tbody td:first-child { font-weight: 600; color: #111; }
            .footer { margin-top: 24px; font-size: 8px; color: #9CA3AF; border-top: 1px solid #E5E7EB; padding-top: 8px; display:flex; justify-content:space-between; }
            @page { margin: 16mm; size: A4 landscape; }
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <h2>${title}</h2>
              <div style="font-size:9px;color:#6B7280;">Generated: ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</div>
            </div>
            <div style="text-align:right;">
              <div class="brand">company</div>
              <div class="brand-sub">globalerp by company.ai</div>
            </div>
          </div>
          <table>
            <thead><tr>${tableData.headers.map(h => `<th>${h}</th>`).join("")}</tr></thead>
            <tbody>${tableData.rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody>
          </table>
          <div class="footer">
            <span>[Company Name] · company@company.in · www.company.in</span>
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

  const options = [
    {
      id: "print",
      label: "Print",
      icon: <Printer className="w-4 h-4" />,
      color: "#374151",
      bg: "#F9FAFB",
      border: "#E5E7EB",
      action: handlePrint,
    },
    {
      id: "excel",
      label: "Excel / CSV",
      icon: <FileSpreadsheet className="w-4 h-4" />,
      color: "#166534",
      bg: "#F0FDF4",
      border: "#BBF7D0",
      action: handleExcel,
    },
    {
      id: "docx",
      label: "Word (.doc)",
      icon: <FileText className="w-4 h-4" />,
      color: "#1D4ED8",
      bg: "#EFF6FF",
      border: "#BFDBFE",
      action: handleDocx,
    },
    {
      id: "pdf",
      label: "PDF",
      icon: <File className="w-4 h-4" />,
      color: "#9F1239",
      bg: "#FFF1F2",
      border: "#FECDD3",
      action: handlePdf,
    },
  ];

  return (
    <div className="relative inline-block" ref={menuRef}>
      {/* Trigger button */}
      <button
        ref={triggerRef}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border"
        style={{
          backgroundColor: "#010073",
          color: "#fff",
          borderColor: "#010073",
          fontFamily: "Montserrat, sans-serif",
          letterSpacing: "0.02em",
        }}
        title="Export table"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Export</span>
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {/* Dropdown */}
      {open && (
        createPortal(
          <div
            ref={panelRef}
            className="rounded-xl shadow-xl border border-gray-100 overflow-hidden"
            style={{ ...menuStyle, backgroundColor: "#fff" }}
          >
            <div
              className="px-3 py-2 text-[10px] font-semibold uppercase tracking-widest"
              style={{ color: "#9CA3AF", borderBottom: "1px solid #F3F4F6", fontFamily: "Montserrat, sans-serif" }}
            >
              Export As
            </div>
            {options.map((opt) => (
              <button
                key={opt.id}
                onClick={opt.action}
                disabled={exporting === opt.id}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium transition-colors hover:opacity-90"
                style={{
                  color: opt.color,
                  backgroundColor: exporting === opt.id ? opt.bg : "#fff",
                  fontFamily: "Montserrat, sans-serif",
                  borderBottom: "1px solid #F9FAFB",
                }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = opt.bg; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = exporting === opt.id ? opt.bg : "#fff"; }}
              >
                <span
                  className="flex items-center justify-center w-7 h-7 rounded-md flex-shrink-0"
                  style={{ backgroundColor: opt.bg, border: `1px solid ${opt.border}`, color: opt.color }}
                >
                  {opt.icon}
                </span>
                <span>{exporting === opt.id ? "Exporting..." : opt.label}</span>
              </button>
            ))}
          </div>,
          document.body
        )
      )}
    </div>
  );
}

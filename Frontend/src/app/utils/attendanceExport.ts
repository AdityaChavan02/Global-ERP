import { csvField } from "./safeExport";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import { ExportAttendanceRecord } from "../services/hrmsApi";
import { formatHM } from "./hoursFormat";

export function formatTimeDisplay(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
}

/** Both pairs of a double shift; a time on the following day (night shift) is marked +1. */
function punchCell(r: ExportAttendanceRecord, side: "punchIn" | "punchOut"): string {
  const times = [r[side], side === "punchIn" ? r.punchIn2 : r.punchOut2].filter(Boolean) as string[];
  if (times.length === 0) return "-";
  return times.map((t) => formatTimeDisplay(t) + (new Date(t).toLocaleDateString("en-CA") > r.rawDate ? " (+1)" : "")).join(" / ");
}

export function formatHours(hrs: number | null | undefined): string {
  if (hrs == null || isNaN(hrs)) return "-";
  return `${formatHM(hrs)} hrs`;
}

/** Export records to CSV and trigger browser download. */
export function exportAttendanceToCsv(filename: string, records: ExportAttendanceRecord[]) {
  const headers = [
    "Employee ID",
    "Employee Name",
    "Company",
    "Department",
    "Employment Type",
    "Date (Day)",
    "Shift",
    "Punch In",
    "Punch Out",
    "Hours Worked",
    "Overtime Hours",
    "Status",
    "Late",
    "Short Hours",
  ];

  const rows = records.map((r) => [
    csvField(r.employeeId),
    csvField(r.employeeName),
    csvField(r.company),
    csvField(r.department),
    csvField(r.employmentType),
    csvField(r.date),
    csvField(r.shiftName),
    punchCell(r, "punchIn"),
    punchCell(r, "punchOut"),
    formatHM(r.hoursWorked),
    formatHM(r.overtimeHours ?? 0),
    csvField(r.status),
    r.isLate ? "YES" : "NO",
    r.isShortHours ? "YES" : "NO",
  ]);

  const csvContent = [headers.join(","), ...rows.map((row) => row.join(","))].join("\r\n");
  const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Export records to Excel (.xlsx) and trigger browser download. */
export function exportAttendanceToExcel(filename: string, sheetTitle: string, records: ExportAttendanceRecord[]) {
  const data = records.map((r) => ({
    "Employee ID": r.employeeId,
    "Employee Name": r.employeeName,
    "Company": r.company,
    "Department": r.department,
    "Employment Type": r.employmentType,
    "Date (Day)": r.date,
    "Shift": r.shiftName,
    "Punch In": punchCell(r, "punchIn"),
    "Punch Out": punchCell(r, "punchOut"),
    "Hours Worked": formatHM(r.hoursWorked),
    "Overtime Hours": formatHM(r.overtimeHours ?? 0),
    "Status": r.status,
    "Late": r.isLate ? "YES" : "NO",
    "Short Hours": r.isShortHours ? "YES" : "NO",
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetTitle.slice(0, 31));

  // Set column widths
  worksheet["!cols"] = [
    { wch: 12 }, // ID
    { wch: 24 }, // Name
    { wch: 22 }, // Company
    { wch: 16 }, // Dept
    { wch: 16 }, // Type
    { wch: 18 }, // Date
    { wch: 14 }, // Shift
    { wch: 12 }, // In
    { wch: 12 }, // Out
    { wch: 14 }, // Hours
    { wch: 14 }, // OT
    { wch: 12 }, // Status
    { wch: 8 },  // Late
    { wch: 10 }, // Short
  ];

  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

/** Export records to cleanly formatted PDF and trigger browser download. */
export function exportAttendanceToPdf(
  filename: string,
  title: string,
  subtitle: string,
  records: ExportAttendanceRecord[]
) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  let y = 14;

  // Header Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(30, 41, 59); // slate-800
  doc.text(title, margin, y);

  // Subtitle / Filters
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139); // slate-500
  doc.text(`${subtitle} • Generated: ${new Date().toLocaleString("en-GB")} • Total Records: ${records.length}`, margin, y);

  y += 7;

  // Columns specification
  const cols = [
    { label: "Emp ID", width: 20 },
    { label: "Name", width: 42 },
    { label: "Company", width: 36 },
    { label: "Date", width: 30 },
    { label: "Shift", width: 22 },
    { label: "In Time", width: 22 },
    { label: "Out Time", width: 22 },
    { label: "Hours", width: 18 },
    { label: "OT", width: 16 },
    { label: "Status", width: 20 },
    { label: "Late", width: 14 },
    { label: "Penalty", width: 18 },
  ];

  const colX: number[] = [];
  let currX = margin;
  for (const c of cols) {
    colX.push(currX);
    currX += c.width;
  }

  const drawTableHeader = () => {
    doc.setFillColor(241, 245, 249); // slate-100
    doc.rect(margin, y - 4, pageWidth - margin * 2, 7, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);

    cols.forEach((c, idx) => {
      doc.text(c.label, colX[idx] + 1, y);
    });
    y += 4;
  };

  drawTableHeader();

  // Print records
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);

  records.forEach((r, idx) => {
    // Check if new page needed
    if (y > pageHeight - 12) {
      doc.addPage();
      y = 14;
      drawTableHeader();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y - 3.5, pageWidth - margin * 2, 5, "F");
    }

    doc.setTextColor(30, 41, 59);
    doc.text(r.employeeId, colX[0] + 1, y);
    doc.text(r.employeeName.slice(0, 24), colX[1] + 1, y);
    doc.text(r.company.slice(0, 20), colX[2] + 1, y);
    doc.text(r.date, colX[3] + 1, y);
    doc.text(r.shiftName.slice(0, 12), colX[4] + 1, y);
    doc.text(punchCell(r, "punchIn"), colX[5] + 1, y);
    doc.text(punchCell(r, "punchOut"), colX[6] + 1, y);
    doc.text(formatHM(r.hoursWorked), colX[7] + 1, y);
    doc.text(r.overtimeHours > 0 ? formatHM(r.overtimeHours) : "-", colX[8] + 1, y);

    // Status color
    if (r.status === "PRESENT") doc.setTextColor(22, 101, 52); // green
    else if (r.status === "LATE") doc.setTextColor(180, 83, 9); // amber
    else doc.setTextColor(185, 28, 28); // red
    doc.text(r.status, colX[9] + 1, y);

    doc.setTextColor(51, 65, 85);
    doc.text(r.isLate ? "YES" : "-", colX[10] + 1, y);
    doc.text(r.penalty !== "NONE" ? r.penalty : "-", colX[11] + 1, y);

    y += 5;
  });

  doc.save(`${filename}.pdf`);
}

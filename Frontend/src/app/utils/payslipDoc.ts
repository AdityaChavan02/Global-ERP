/* src/app/utils/payslipDoc.ts
 * Shared payslip PDF rendering + download helpers. The company payslip
 * layout lives here so every screen that hands an employee a payslip (My
 * Salary & Payslips, the Employee Master payslips drawer) renders the same
 * document. */
import type { Payslip } from "../services/payslipApi";
import { formatPayMonth } from "./payslipCalculator";
import { generatePdfFromHtml } from "./pdfGenerator";
import { COMPANY_INFO } from "../lib/docTemplates/companyInfo";

const inr = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function buildPayslipHtml(p: Payslip): string {
  const row = (label: string, value: number) => `
    <tr>
      <td style="padding:6px 4px;border-bottom:1px solid #f1f5f9;color:#334155;">${label}</td>
      <td style="padding:6px 4px;border-bottom:1px solid #f1f5f9;text-align:right;color:#0f172a;font-weight:600;">${inr(value)}</td>
    </tr>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body { font-family: Arial, Helvetica, sans-serif; margin: 0; padding: 32px; color: #0f172a; }
    .header { display:flex; justify-content:space-between; align-items:flex-start; border-bottom: 2px solid #010073; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { font-size: 22px; font-weight: 900; color: #010073; letter-spacing: 1px; }
    .brand-sub { font-size: 9px; color: #0dc74b; letter-spacing: 2px; }
    .title { font-size: 20px; font-weight: 700; color: #010073; }
    .subtitle { font-size: 12px; color: #64748b; margin-top: 2px; }
    .grid { display:grid; grid-template-columns: 1fr 1fr; gap: 8px 24px; margin-bottom: 24px; font-size: 12px; }
    .grid .label { color: #64748b; }
    .grid .value { font-weight: 600; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th { text-align: left; padding: 6px 4px; border-bottom: 2px solid #e2e8f0; color: #64748b; font-size: 11px; text-transform: uppercase; }
    .net { display:flex; justify-content:space-between; margin-top: 20px; padding: 12px 16px; background: #f0fdf4; border-radius: 8px; font-weight: 700; font-size: 14px; }
    .footer { margin-top: 28px; padding-top: 10px; border-top: 1px solid #e5e7eb; font-size: 8px; color: #9ca3af; }
  </style></head><body>
    <div class="header">
      <div>
        <div class="title">Payslip</div>
        <div class="subtitle">${formatPayMonth(p.payMonth, p.payYear)}</div>
      </div>
      <div style="text-align:right;">
        <div class="brand">${COMPANY_INFO.name}</div>
        <div class="brand-sub">global-erp</div>
      </div>
    </div>
    <div class="grid">
      <div><span class="label">Employee</span></div><div><span class="value">${p.employeeName}</span></div>
      <div><span class="label">Employee Code</span></div><div><span class="value">${p.empNo}</span></div>
      <div><span class="label">Designation</span></div><div><span class="value">${p.designation ?? "-"}</span></div>
      <div><span class="label">Department</span></div><div><span class="value">${p.department ?? "-"}</span></div>
      <div><span class="label">Paid Days</span></div><div><span class="value">${p.paidDays} / ${p.totalDays}</span></div>
      <div><span class="label">LOP Days</span></div><div><span class="value">${p.lopDays}</span></div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;">
      <div>
        <table><thead><tr><th colspan="2">Earnings</th></tr></thead><tbody>
          ${row("Basic Salary", p.basicSalary)}
          ${row("HRA", p.hra)}
          ${row("Conveyance", p.conveyance)}
          ${row("Medical Allowance", p.medicalAllowance)}
          ${row("Flexi Allowance", p.flexiAllowance)}
          ${row("Gross Earnings", p.grossEarnings)}
        </tbody></table>
      </div>
      <div>
        <table><thead><tr><th colspan="2">Deductions</th></tr></thead><tbody>
          ${row("EPF", p.epf)}
          ${row("Professional Tax", p.pt)}
          ${row("ESI", p.esi)}
          ${row("TDS", p.tds)}
          ${row("Total Deductions", p.totalDeductions)}
        </tbody></table>
      </div>
    </div>
    <div class="net"><span>Net Payable</span><span>${inr(p.netPayable)}</span></div>
    <div class="footer">${COMPANY_INFO.name} &middot; Generated ${new Date().toLocaleDateString("en-GB")}. This is a system-generated payslip.</div>
  </body></html>`;
}

/** `{Employee Name}_{Month Year}.pdf` - the filename the payslip downloads as. */
export function payslipFileName(p: Payslip): string {
  return `${p.employeeName.replace(/\s+/g, " ").trim()}_${formatPayMonth(p.payMonth, p.payYear)}.pdf`;
}

/** Open the payslip PDF in a new browser tab; a popup-blocked fallback
 *  downloads it directly. */
export async function previewPayslip(p: Payslip): Promise<void> {
  const file = await generatePdfFromHtml(buildPayslipHtml(p), payslipFileName(p));
  const url = URL.createObjectURL(file);
  const win = window.open(url, "_blank");
  if (!win) {
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Render the payslip to a PDF blob URL (for an in-app viewer). Caller
 *  revokes it. */
export async function payslipBlobUrl(p: Payslip): Promise<string> {
  const file = await generatePdfFromHtml(buildPayslipHtml(p), payslipFileName(p));
  return URL.createObjectURL(file);
}

/** Download one payslip straight to disk. */
export async function downloadPayslip(p: Payslip): Promise<void> {
  const file = await generatePdfFromHtml(buildPayslipHtml(p), payslipFileName(p));
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Every payslip, zipped, each named `{Employee Name}_{Month Year}.pdf`. */
export async function downloadAllPayslips(payslips: Payslip[]): Promise<void> {
  if (payslips.length === 0) return;
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  for (const p of payslips) {
    const file = await generatePdfFromHtml(buildPayslipHtml(p), payslipFileName(p));
    zip.file(payslipFileName(p), await file.arrayBuffer());
  }
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
  const who = (payslips[0].employeeName || "employee").replace(/[^a-z0-9_-]/gi, "_");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Payslips_${who}.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

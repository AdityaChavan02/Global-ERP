import { useEffect, useState } from "react";
import { Eye, Download, DownloadCloud } from "lucide-react";

import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { hrmsApi, SalaryStructure } from "../../services/hrmsApi";
import { payslipApi, Payslip } from "../../services/payslipApi";
import { formatPayMonth } from "../../utils/payslipCalculator";
import { generatePdfFromHtml } from "../../utils/pdfGenerator";
import { getCurrentUser } from "../../utils/auth";

const inr = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const inr0 = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/* ── Payslip PDF (company format) ─────────────────────────────────────────── */

function buildPayslipHtml(p: Payslip): string {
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
        <div class="brand">company</div>
        <div class="brand-sub">globalerp by company.ai</div>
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
    <div class="footer">[Company Name] · Generated ${new Date().toLocaleDateString("en-GB")}. This is a system-generated payslip.</div>
  </body></html>`;
}

/** `{Employee Name}_{Month Year}.pdf` - the filename the payslip downloads as. */
function payslipFileName(p: Payslip): string {
  return `${p.employeeName.replace(/\s+/g, " ").trim()}_${formatPayMonth(p.payMonth, p.payYear)}.pdf`;
}

/** Open the payslip PDF in a new browser tab; the viewer's own toolbar has
 *  the download. A popup-blocked fallback downloads it directly. */
async function previewPayslip(p: Payslip): Promise<void> {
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

/** Download one payslip straight to disk. */
async function downloadPayslip(p: Payslip): Promise<void> {
  const file = await generatePdfFromHtml(buildPayslipHtml(p), payslipFileName(p));
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Every payslip, zipped, each named `{Employee Name}_{Month Year}.pdf`. */
async function downloadAllPayslips(payslips: Payslip[]): Promise<void> {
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

/* ── Page ────────────────────────────────────────────────────────────────── */

export default function SalaryAndPayslips() {
  const user = getCurrentUser();
  const empno = user?.employee_id ?? null;

  const [structure, setStructure] = useState<SalaryStructure | null>(null);
  const [structureErr, setStructureErr] = useState<string | null>(null);
  const [structureLoading, setStructureLoading] = useState(!!empno);

  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [payslipsLoading, setPayslipsLoading] = useState(!!empno);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!empno) return; // the "no record" state is handled in render
    (async () => {
      try {
        const res = await hrmsApi.getSalaryStructure(empno);
        setStructure(res.data as SalaryStructure);
      } catch (e: unknown) {
        setStructureErr(e instanceof Error ? e.message : "No salary structure found yet - check with HR.");
      } finally {
        setStructureLoading(false);
      }
    })();
    (async () => {
      try {
        const res = await payslipApi.listMine(empno);
        setPayslips(res.data ?? []);
      } catch {
        setPayslips([]);
      } finally {
        setPayslipsLoading(false);
      }
    })();
  }, [empno]);

  const [downloadingAll, setDownloadingAll] = useState(false);

  const openPayslip = async (p: Payslip) => {
    setBusyId(p.id);
    try {
      await previewPayslip(p);
    } finally {
      setBusyId(null);
    }
  };

  const savePayslip = async (p: Payslip) => {
    setBusyId(p.id);
    try {
      await downloadPayslip(p);
    } finally {
      setBusyId(null);
    }
  };

  const saveAllPayslips = async () => {
    setDownloadingAll(true);
    try {
      await downloadAllPayslips(payslips);
    } finally {
      setDownloadingAll(false);
    }
  };

  return (
    <PageContainer title="Salary and Payslips">
      {!empno ? (
        <Card className="max-w-2xl">
          <CardContent className="pt-6 py-8 text-center text-body text-muted-foreground">
            No employee record is linked to this account.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,34rem)_1fr]">
          {/* ── Salary structure ── */}
          <Card>
            <CardContent className="pt-6">
              <div className="text-overline text-muted-foreground mb-3">Salary Structure</div>
              {structureLoading && <div className="py-8 text-center text-body text-muted-foreground">Loading...</div>}
              {!structureLoading && structureErr && (
                <div className="py-8 text-center text-body text-muted-foreground">{structureErr}</div>
              )}
              {!structureLoading && structure && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-overline text-muted-foreground">Annual CTC</div>
                      <div className="text-display font-medium text-foreground">{inr0(structure.ctcAnnual)}</div>
                    </div>
                    <Badge variant="outline" className="text-muted-foreground">
                      Effective {new Date(structure.effectiveFrom).toLocaleDateString()}
                    </Badge>
                  </div>

                  <div>
                    <div className="text-overline text-muted-foreground mb-2">Annual Breakup</div>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-body">
                      <Row label="Basic" value={structure.basicAnnual} />
                      <Row label="HRA" value={structure.hraAnnual} />
                      <Row label="Conveyance Allowance" value={structure.conveyanceAnnual} />
                      <Row label="Medical Allowance" value={structure.medicalAnnual} />
                      <Row label="Flexi / Special Allowance" value={structure.flexiAnnual} />
                      <Row label="Gross Salary" value={structure.grossAnnual} strong />
                    </div>
                  </div>

                  <div>
                    <div className="text-overline text-muted-foreground mb-2">Deductions &amp; Contributions</div>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-body">
                      <Row label="Professional Tax" value={structure.ptAnnual} />
                      <Row label="Employee PF" value={structure.pfEmployeeAnnual} />
                      <Row label="Employer PF" value={structure.pfEmployerAnnual} />
                      <Row label="Gratuity" value={structure.gratuityAnnual} />
                      {structure.esiApplicable && (
                        <>
                          <Row label="Employee ESI" value={structure.esiEmployeeAnnual} />
                          <Row label="Employer ESI" value={structure.esiEmployerAnnual} />
                        </>
                      )}
                      <Row label="Net Annual (take-home basis)" value={structure.netAnnual} strong />
                    </div>
                  </div>

                  <p className="border-t border-border pt-2 text-caption text-muted-foreground">
                    This figure excludes TDS, which varies by declared investments and is shown on your payslip.
                    For questions about your structure, contact HR.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* ── Payslips ── */}
          <Card>
            <CardContent className="pt-6">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="text-overline text-muted-foreground">My Payslips</div>
                <button
                  type="button"
                  onClick={saveAllPayslips}
                  disabled={downloadingAll || payslips.length === 0}
                  title="Download all payslips"
                  aria-label="Download all payslips"
                  className="rounded-field p-1.5 text-muted-foreground transition-fast hover:bg-secondary hover:text-foreground disabled:opacity-40"
                >
                  <DownloadCloud className={`size-4 ${downloadingAll ? "animate-pulse" : ""}`} />
                </button>
              </div>
              <div className="min-w-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Month</TableHead>
                      <TableHead>Paid Days</TableHead>
                      <TableHead>Gross</TableHead>
                      <TableHead>Deductions</TableHead>
                      <TableHead>Net Payable</TableHead>
                      <TableHead className="w-8" />
                      <TableHead className="w-8" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payslipsLoading && (
                      <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">Loading...</TableCell></TableRow>
                    )}
                    {!payslipsLoading && payslips.length === 0 && (
                      <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">No payslips generated yet. Check with HR.</TableCell></TableRow>
                    )}
                    {!payslipsLoading && payslips.map((p) => (
                      <TableRow
                        key={p.id}
                        onClick={() => !busyId && openPayslip(p)}
                        className="cursor-pointer hover:bg-muted"
                        title="Open payslip"
                      >
                        <TableCell className="font-medium text-foreground">{formatPayMonth(p.payMonth, p.payYear)}</TableCell>
                        <TableCell className="text-muted-foreground">{p.paidDays} / {p.totalDays}</TableCell>
                        <TableCell className="text-foreground">{inr(p.grossEarnings)}</TableCell>
                        <TableCell className="text-muted-foreground">{inr(p.totalDeductions)}</TableCell>
                        <TableCell className="font-medium text-foreground">{inr(p.netPayable)}</TableCell>
                        <TableCell className="text-right">
                          <button
                            type="button"
                            aria-label="Download payslip"
                            title="Download payslip"
                            disabled={busyId === p.id}
                            onClick={(e) => { e.stopPropagation(); savePayslip(p); }}
                            className="rounded-field p-1 text-muted-foreground transition-fast hover:bg-secondary hover:text-foreground disabled:opacity-50"
                          >
                            <Download className={`size-4 ${busyId === p.id ? "animate-pulse" : ""}`} />
                          </button>
                        </TableCell>
                        <TableCell className="text-right">
                          <button
                            type="button"
                            aria-label="Review payslip"
                            title="Review payslip"
                            disabled={busyId === p.id}
                            onClick={(e) => { e.stopPropagation(); openPayslip(p); }}
                            className="rounded-field p-1 text-muted-foreground transition-fast hover:bg-secondary hover:text-foreground disabled:opacity-50"
                          >
                            <Eye className="size-4" />
                          </button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <p className="mt-3 text-caption text-muted-foreground">
                Click a month to open the payslip PDF in a new tab; download it from the viewer.
              </p>
            </CardContent>
          </Card>
        </div>
      )}
    </PageContainer>
  );
}

function Row({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <>
      <div className={strong ? "font-medium text-foreground" : "text-muted-foreground"}>{label}</div>
      <div className={`text-right ${strong ? "font-medium text-foreground" : "text-foreground"}`}>{inr0(value)}</div>
    </>
  );
}

import { useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Download } from "lucide-react";
import { payslipApi, Payslip } from "../../services/payslipApi";
import { formatPayMonth } from "../../utils/payslipCalculator";
import { generatePdfFromHtml } from "../../utils/pdfGenerator";
import { getCurrentUser } from "../../utils/auth";

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function buildPayslipDownloadHtml(p: Payslip): string {
  const row = (label: string, value: number) => `
    <tr>
      <td style="padding:6px 4px;border-bottom:1px solid #f1f5f9;color:#334155;">${label}</td>
      <td style="padding:6px 4px;border-bottom:1px solid #f1f5f9;text-align:right;color:#0f172a;font-weight:600;">${inr(value)}</td>
    </tr>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body { font-family: 'Montserrat', Arial, sans-serif; margin: 0; padding: 32px; color: #0f172a; }
    .header { display:flex; justify-content:space-between; align-items:flex-start; border-bottom: 2px solid #010073; padding-bottom: 16px; margin-bottom: 20px; }
    .title { font-size: 20px; font-weight: 700; color: #010073; }
    .subtitle { font-size: 12px; color: #64748b; margin-top: 2px; }
    .grid { display:grid; grid-template-columns: 1fr 1fr; gap: 8px 24px; margin-bottom: 24px; font-size: 12px; }
    .grid .label { color: #64748b; }
    .grid .value { font-weight: 600; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th { text-align: left; padding: 6px 4px; border-bottom: 2px solid #e2e8f0; color: #64748b; font-size: 11px; text-transform: uppercase; }
    .net { display:flex; justify-content:space-between; margin-top: 20px; padding: 12px 16px; background: #f0fdf4; border-radius: 8px; font-weight: 700; font-size: 14px; }
  </style></head><body>
    <div class="header">
      <div>
        <div class="title">Payslip</div>
        <div class="subtitle">${formatPayMonth(p.payMonth, p.payYear)}</div>
      </div>
    </div>
    <div class="grid">
      <div><span class="label">Employee</span></div><div><span class="value">${p.employeeName}</span></div>
      <div><span class="label">Employee Code</span></div><div><span class="value">${p.empNo}</span></div>
      <div><span class="label">Designation</span></div><div><span class="value">${p.designation ?? "—"}</span></div>
      <div><span class="label">Department</span></div><div><span class="value">${p.department ?? "—"}</span></div>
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
  </body></html>`;
}

async function downloadPayslip(p: Payslip) {
  const html = buildPayslipDownloadHtml(p);
  const file = await generatePdfFromHtml(html, `payslip-${p.payMonth}-${p.payYear}.pdf`);
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function MyPayslips() {
  const user = getCurrentUser();
  const empno = user?.employee_id ?? null;
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    if (!empno) {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const res = await payslipApi.listMine(empno);
        setPayslips(res.data ?? []);
      } catch {
        setPayslips([]);
      } finally {
        setLoading(false);
      }
    })();
  }, [empno]);

  async function handleDownload(p: Payslip) {
    setDownloadingId(p.id);
    try {
      await downloadPayslip(p);
    } finally {
      setDownloadingId(null);
    }
  }

  if (!empno) {
    return (
      <PageContainer title="My Payslips">
        <Card className="border-border max-w-2xl">
          <CardContent className="pt-6 text-sm text-muted-foreground text-center py-8">
            No employee record is linked to this account.
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer title="My Payslips">
      <Card className="border-border">
        <CardContent className="pt-6">
          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Current &amp; Past Payslips</div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Month</TableHead>
                  <TableHead>Paid Days</TableHead>
                  <TableHead>Gross Earnings</TableHead>
                  <TableHead>Deductions</TableHead>
                  <TableHead>Net Payable</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-8">Loading…</TableCell>
                  </TableRow>
                )}
                {!loading && payslips.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-8">No payslips generated yet. Check with HR.</TableCell>
                  </TableRow>
                )}
                {!loading &&
                  payslips.map((p) => (
                    <TableRow key={p.id} className="hover:bg-muted">
                      <TableCell className="font-medium text-foreground">{formatPayMonth(p.payMonth, p.payYear)}</TableCell>
                      <TableCell className="text-muted-foreground">{p.paidDays} / {p.totalDays}</TableCell>
                      <TableCell className="text-foreground">{inr(p.grossEarnings)}</TableCell>
                      <TableCell className="text-muted-foreground">{inr(p.totalDeductions)}</TableCell>
                      <TableCell className="text-foreground font-semibold">{inr(p.netPayable)}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" disabled={downloadingId === p.id} onClick={() => handleDownload(p)}>
                          <Download size={13} className="mr-1" />
                          {downloadingId === p.id ? "…" : "Download"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </PageContainer>
  );
}

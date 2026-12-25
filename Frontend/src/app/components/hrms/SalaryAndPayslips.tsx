import { MyAdvanceCard } from "./AdvanceAccount";
import { MyMonthCard, MySalaryPreview } from "./SalaryLedger";
import { useEffect, useState } from "react";
import { DownloadMenu } from "../ui/download-menu";
import { Eye, DownloadCloud } from "lucide-react";

import { RowActions } from "../ui/row-actions";
import { useIsMobile } from "../ui/use-mobile";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { hrmsApi, SalaryStructure } from "../../services/hrmsApi";
import { payslipApi, Payslip } from "../../services/payslipApi";
import { downloadPayslip, downloadAllPayslips, payslipBlobUrl, payslipFileName } from "../../utils/payslipDoc";
import { formatPayMonth } from "../../utils/payslipCalculator";
import { getCurrentUser } from "../../utils/auth";
import { notify } from "../ui/notify";
import { EmployeeDocumentPreviewDrawer } from "./EmployeeDocumentPreviewDrawer";

const inr = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const inr0 = (n: number) => `₹${n.toLocaleString("en-IN")}`;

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

  const phone = useIsMobile();
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [preview, setPreview] = useState<{ label: string; url: string; fileName: string } | null>(null);

  const openPayslip = async (p: Payslip) => {
    setBusyId(p.id);
    try {
      if (preview) URL.revokeObjectURL(preview.url);
      const url = await payslipBlobUrl(p);
      setPreview({ label: `Payslip - ${formatPayMonth(p.payMonth, p.payYear)}`, url, fileName: payslipFileName(p) });
    } catch {
      notify.error("Could not open that payslip.");
    } finally {
      setBusyId(null);
    }
  };

  const closePreview = () => {
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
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
        <div className="grid gap-4 @3xl:grid-cols-[minmax(0,34rem)_1fr]">
          <div className="@3xl:col-span-2 max-md:order-first">
            <div className="text-2xl font-bold leading-tight text-foreground">{user?.name ?? "My salary"}</div>
            <div className="text-section font-bold text-muted-foreground">{empno}</div>
          </div>
          <div className="max-md:order-first @3xl:col-span-2 empty:hidden"><MySalaryPreview /></div>
          <div className="max-md:order-first @3xl:col-span-2 empty:hidden"><MyMonthCard /></div>
          <div className="max-md:order-3 @3xl:col-span-2 empty:hidden"><MyAdvanceCard /></div>

          {/* ── Salary structure ── */}
          <Card className="max-md:order-2">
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
                      Effective {new Date(structure.effectiveFrom).toLocaleDateString("en-GB")}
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
              {phone && (
                <ul className="divide-y divide-border">
                  {payslipsLoading && <li className="py-6 text-center text-muted-foreground">Loading...</li>}
                  {!payslipsLoading && payslips.length === 0 && <li className="py-6 text-center text-muted-foreground">No payslips generated yet. Check with HR.</li>}
                  {!payslipsLoading && payslips.map((p) => (
                    <li key={p.id} className="flex items-center gap-2">
                      <button type="button" disabled={busyId === p.id} onClick={() => openPayslip(p)} className="flex min-h-16 min-w-0 flex-1 items-center justify-between gap-3 text-left active:opacity-70">
                        <span className="min-w-0"><span className="block text-body font-medium text-foreground">{formatPayMonth(p.payMonth, p.payYear)}</span><span className="block truncate text-caption text-muted-foreground">{user?.name} · {empno}</span></span>
                        <span className="text-section font-semibold text-foreground">{inr(p.netPayable)}</span>
                      </button>
                      <RowActions moreActions={[
                        { kind: "view", label: "Preview", onClick: () => openPayslip(p) },
                        { kind: "download", label: "Download", onClick: () => savePayslip(p) },
                      ]} />
                    </li>
                  ))}
                </ul>
              )}
              <div className={phone ? "hidden" : "min-w-0 overflow-x-auto"}>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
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
                      <TableRow><TableCell colSpan={8} className="py-8 text-center text-muted-foreground">Loading...</TableCell></TableRow>
                    )}
                    {!payslipsLoading && payslips.length === 0 && (
                      <TableRow><TableCell colSpan={8} className="py-8 text-center text-muted-foreground">No payslips generated yet. Check with HR.</TableCell></TableRow>
                    )}
                    {!payslipsLoading && payslips.map((p) => (
                      <TableRow
                        key={p.id}
                        onClick={() => !busyId && openPayslip(p)}
                        className="cursor-pointer hover:bg-muted"
                        title="Open payslip"
                      >
                        <TableCell className="text-foreground">{user?.name}</TableCell>
                        <TableCell className="font-medium text-foreground">{formatPayMonth(p.payMonth, p.payYear)}</TableCell>
                        <TableCell className="text-muted-foreground">{p.paidDays} / {p.totalDays}</TableCell>
                        <TableCell className="text-foreground">{inr(p.grossEarnings)}</TableCell>
                        <TableCell className="text-muted-foreground">{inr(p.totalDeductions)}</TableCell>
                        <TableCell className="font-medium text-foreground">{inr(p.netPayable)}</TableCell>
                        <TableCell className="text-right">
                          <DownloadMenu label="Download payslip" options={[{ format: "PDF", run: () => savePayslip(p) }]} busy={busyId === p.id} />
                        </TableCell>
                        <TableCell className="text-right">
                          <button
                            type="button"
                            aria-label="Review payslip"
                            title="Review payslip"
                            disabled={busyId === p.id}
                            onClick={(e) => { e.stopPropagation(); openPayslip(p); }}
                            className="rounded-field p-1 text-warn transition-fast hover:bg-warn-soft disabled:opacity-50"
                          >
                            <Eye className={`size-4 ${busyId === p.id ? "animate-pulse" : ""}`} />
                          </button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <EmployeeDocumentPreviewDrawer
        open={!!preview}
        onClose={closePreview}
        title={preview?.label ?? "Payslip"}
        docs={preview ? [preview] : []}
      />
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

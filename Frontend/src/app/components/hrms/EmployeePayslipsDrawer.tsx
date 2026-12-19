import { useEffect, useState } from "react";
import { DownloadMenu } from "../ui/download-menu";
import { DownloadCloud, Eye, FileWarning, Loader2 } from "lucide-react";

import { ResizableDrawer } from "../ui/resizable-drawer";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { notify } from "../ui/notify";
import { payslipApi, Payslip } from "../../services/payslipApi";
import { formatPayMonth } from "../../utils/payslipCalculator";
import { payslipBlobUrl, payslipFileName, downloadPayslip, downloadAllPayslips } from "../../utils/payslipDoc";
import { EmployeeDocumentPreviewDrawer } from "./EmployeeDocumentPreviewDrawer";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/**
 * Every payslip for one employee, in a table, inside a right drawer - the
 * HR-side counterpart of hrms/SalaryAndPayslips. Same drawer mechanics as
 * the Tasks drawer.
 */
export function EmployeePayslipsDrawer({
  empNo,
  employeeName,
  open,
  onClose,
}: {
  empNo: string | null;
  employeeName: string;
  open: boolean;
  onClose: () => void;
}) {
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [preview, setPreview] = useState<{ label: string; url: string; fileName: string } | null>(null);
  const previewPayslip = async (p: Payslip) => {
    const url = await payslipBlobUrl(p);
    setPreview({ label: `Payslip - ${formatPayMonth(p.payMonth, p.payYear)}`, url, fileName: payslipFileName(p) });
  };
  const closePreview = () => { if (preview) URL.revokeObjectURL(preview.url); setPreview(null); };

  useEffect(() => {
    if (!open || !empNo) return;
    let cancelled = false;
    payslipApi
      .listMine(empNo)
      .then((res) => {
        if (cancelled) return;
        setPayslips(res.data ?? []);
        setLoadedFor(empNo);
      })
      .catch(() => {
        if (cancelled) return;
        setPayslips([]);
        setLoadedFor(empNo);
      });
    return () => {
      cancelled = true;
    };
  }, [open, empNo]);

  const loading = open && !!empNo && loadedFor !== empNo;

  const withBusy = async (p: Payslip, fn: (p: Payslip) => Promise<void>) => {
    setBusyId(p.id);
    try {
      await fn(p);
    } catch {
      notify.error("We couldn't open that payslip just now. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const saveAll = async () => {
    setDownloadingAll(true);
    try {
      await downloadAllPayslips(payslips);
    } catch {
      notify.error("We couldn't build the zip just now. Please try again.");
    } finally {
      setDownloadingAll(false);
    }
  };

  return (
    <>
    <ResizableDrawer
      open={open}
      onClose={onClose}
      title={`${employeeName} - Payslips`}
      subtitle={payslips.length > 0 ? `${payslips.length} payslip${payslips.length === 1 ? "" : "s"}` : undefined}
      size="regular"
      headerAction={
        <button
          type="button"
          onClick={saveAll}
          disabled={downloadingAll || payslips.length === 0}
          title="Download all payslips"
          aria-label="Download all payslips"
          className="mr-6 mt-0.5 inline-flex items-center gap-1 rounded-field px-2 py-1 text-caption text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
        >
          <DownloadCloud className={`h-4 w-4 ${downloadingAll ? "animate-pulse" : ""}`} />
        </button>
      }
    >
      <div className="p-4">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-caption text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading payslips...
          </div>
        ) : payslips.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-caption text-muted-foreground">
            <FileWarning className="h-6 w-6" />
            No payslips generated for this employee yet.
          </div>
        ) : (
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
                {payslips.map((p) => (
                  <TableRow
                    key={p.id}
                    onClick={() => !busyId && withBusy(p, previewPayslip)}
                    className="cursor-pointer hover:bg-muted"
                    title="Open payslip"
                  >
                    <TableCell className="font-medium text-foreground">{formatPayMonth(p.payMonth, p.payYear)}</TableCell>
                    <TableCell className="text-muted-foreground">{p.paidDays} / {p.totalDays}</TableCell>
                    <TableCell className="text-foreground">{inr(p.grossEarnings)}</TableCell>
                    <TableCell className="text-muted-foreground">{inr(p.totalDeductions)}</TableCell>
                    <TableCell className="font-medium text-foreground">{inr(p.netPayable)}</TableCell>
                    <TableCell className="text-right">
                      <DownloadMenu label="Download payslip" options={[{ format: "PDF", run: () => withBusy(p, downloadPayslip) }]} busy={busyId === p.id} />
                    </TableCell>
                    <TableCell className="text-right">
                      <button
                        type="button"
                        aria-label="Review payslip"
                        title="Review payslip"
                        disabled={busyId === p.id}
                        onClick={(e) => { e.stopPropagation(); withBusy(p, previewPayslip); }}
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
        )}
      </div>
    </ResizableDrawer>
    <EmployeeDocumentPreviewDrawer open={!!preview} onClose={closePreview} title={preview?.label ?? "Payslip"} docs={preview ? [preview] : []} />
    </>
  );
}

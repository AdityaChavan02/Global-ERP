import PayslipMailPanel from "./PayslipMailPanel";
import { fetchPayslipPdf } from "../../utils/payslipPdfClient";
import { useState, useEffect, useMemo, useRef } from "react";
import { formatHM, parseHM } from "../../utils/hoursFormat";
import {
  Banknote,
  Eye,
  DollarSign,
  Check,
  FileText,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Download,
  Printer,
  Send,
  X,
  Search,
  RefreshCw,
} from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { buildPayslipHtml } from "../../utils/hrDocumentBuilders";
import { formatPayMonth, calculatePayslip, PayslipExtraOptions } from "../../utils/payslipCalculator";
import { CtcPolicy, DEFAULT_CTC_POLICY, ctcPolicyFromConfig } from "../../utils/ctcCalculator";
import type { PayStructureMonthly } from "../../utils/payslipCalculator";
import { hrmsApi } from "../../services/hrmsApi";
import {
  getEmployeesPaged,
  getPayslipsByMonth,
  getCurrentPayPeriod,
  generateBulkPayslips,
  generatePayslip as apiGeneratePayslip,
  PayslipData,
} from "../../services/adminApi";
import { notify } from "../ui/notify";
import { downloadHtmlAsPdf, renderHtmlToPdfBlob } from "../../utils/pdfUtils";
import JSZip from "jszip";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";

interface MasterRecord {
  id: string;
  email: string;
  role: string;
  form: any;
  status: string;
  savedAt: string;
  ctcPA?: number | null;
  [key: string]: any;
}

/** Hours typed as H.MM (1.30 = 1 h 30 min). Commits on blur; bad text reverts. */
function HmInput({ value, onCommit }: { value: number; onCommit: (hours: number) => void }) {
  const [text, setText] = useState(formatHM(value));
  useEffect(() => setText(formatHM(value)), [value]);
  return (
    <input
      type="text"
      inputMode="decimal"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const parsed = parseHM(text);
        if (parsed === null) {
          setText(formatHM(value));
          return;
        }
        onCommit(parsed);
        setText(formatHM(parsed));
      }}
      className="w-20 text-center text-caption font-bold border border-border rounded-field px-1.5 py-1 bg-background text-foreground focus:ring-1 focus:ring-primary focus:outline-none"
      title="Overtime hours as H.MM"
    />
  );
}

export default function PayslipGenerationHrms() {
  const [masterData, setMasterData] = useState<MasterRecord[]>([]);
  const [payslipMonth, setPayslipMonth] = useState<number>(new Date().getMonth() + 1);
  const [payslipYear, setPayslipYear] = useState<number>(new Date().getFullYear());
  const [payslipTotalDays, setPayslipTotalDays] = useState<number>(30);
  const [payslipLopMap, setPayslipLopMap] = useState<Record<string, number>>({});
  const [workedDaysMap, setWorkedDaysMap] = useState<Record<string, number>>({});
  const [otHoursMap, setOtHoursMap] = useState<Record<string, number>>({});
  const [advanceMap, setAdvanceMap] = useState<Record<string, number>>({});
  const [otEligibleMap, setOtEligibleMap] = useState<Record<string, boolean>>({});
  const [dayBreakdownMap, setDayBreakdownMap] = useState<Record<string, { holiday: number; weeklyOff: number; leave: number; worked?: number; arrearsEarned?: number; arrearsAdjusted?: number; arrearsBalance?: number; leaveAdjusted?: number }>>({});
  const [structureMap, setStructureMap] = useState<Record<string, PayStructureMonthly>>({});
  const [leaveMap, setLeaveMap] = useState<Record<string, { earned: number; takenThisMonth: number; balance: number }>>({});
  const [ctcPolicy, setCtcPolicy] = useState<CtcPolicy>(DEFAULT_CTC_POLICY);
  const [payPolicy, setPayPolicy] = useState<any>(undefined);
  const [hourlyRateMap, setHourlyRateMap] = useState<Record<string, number>>({});
  const [scopeDepartments, setScopeDepartments] = useState<string[]>([]);
  const [esiRates, setEsiRates] = useState<{ employee: number; employer: number } | undefined>(undefined);
  const [periodLoading, setPeriodLoading] = useState(true);
  const [payslipGenerating, setPayslipGenerating] = useState<string | null>(null);
  const [payslipHistory, setPayslipHistory] = useState<PayslipData[]>([]);
  const [payslipShowHistory, setPayslipShowHistory] = useState(false);
  const [payslipHistoryLoading, setPayslipHistoryLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Multi-Month Export Modal state
  const [isZipModalOpen, setIsZipModalOpen] = useState(false);
  const [selectedZipMonths, setSelectedZipMonths] = useState<{ month: number; year: number; label: string }[]>([]);
  const [zipProgress, setZipProgress] = useState<string | null>(null);

  // Preview Modal state
  const [previewPayslipData, setPreviewPayslipData] = useState<any | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [previewPdfError, setPreviewPdfError] = useState<string | null>(null);
  const [previewSending, setPreviewSending] = useState(false);

  // The preview shows the very PDF that is emailed (drawn by the server), so what you see is what is sent.
  useEffect(() => {
    if (!previewPayslipData) { setPreviewPdfUrl(null); setPreviewPdfError(null); return; }
    let cancelled = false;
    let url: string | null = null;
    setPreviewPdfUrl(null); setPreviewPdfError(null);
    fetchPayslipPdf({ ...previewPayslipData, empNo: previewPayslipData.empNo ?? previewPayslipData.employeeCode }, "payslip.pdf")
      .then((f) => { if (cancelled) return; url = URL.createObjectURL(f); setPreviewPdfUrl(url); })
      .catch((e) => { if (!cancelled) setPreviewPdfError(e?.message || "Could not draw the payslip."); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [previewPayslipData]);

  async function handleSendPreviewMail() {
    if (!previewPayslipData) return;
    const code = previewPayslipData.employeeCode ?? previewPayslipData.empNo;
    if (!window.confirm(`Email ${previewPayslipData.employeeName}'s payslip for ${formatPayMonth(payslipMonth, payslipYear)} now? It goes to their personal email, or to the department mailbox if they have none.`)) return;
    setPreviewSending(true);
    try {
      const res = await hrmsApi.sendPayslipMail({ month: payslipMonth, year: payslipYear, empNos: [code], resend: true });
      const r = res.report;
      if (!res.success || !r) notify.error(res.message || "The payslip could not be sent.");
      else if (r.failed > 0) notify.error(r.mails.find((m) => !m.ok)?.error || "The payslip could not be sent.");
      else if (r.sent === 0) notify.error("Nothing was sent. This person's payslip is not in the mail plan (check the payroll scope).");
      else notify.success(`Payslip emailed to ${r.mails[0]?.recipient ?? "the recipient"}.`);
    } catch (e: any) {
      notify.error(e?.message || "The payslip could not be sent.");
    } finally { setPreviewSending(false); }
  }

  // PF ceiling / cap come from Policy Configuration so HR can change 1800 to 3000 later without a release.
  useEffect(() => {
    hrmsApi
      .listPolicyConfig()
      .then((res) => setCtcPolicy(ctcPolicyFromConfig(res.data as any)))
      .catch(() => setCtcPolicy(DEFAULT_CTC_POLICY));
  }, []);

  // Load employee master records
  useEffect(() => {
    getEmployeesPaged({ limit: 1000 })
      .then((res: any) => {
        if (res && res.success && res.data) {
          setMasterData(
            res.data.map((m: any) => ({
              id: m.EMPNO,
              candidateId: m.candidateId || undefined,
              savedAt: m.created_at || m.updated_at,
              ctcPA: m.ctcPA || m.formData?.ctcPA || m.formData?.annualCTC || "",
              ctcBreakdown: m.ctcBreakdown || m.formData?.ctcBreakdown || null,
              form: {
                ...m,
                employeeNumber: m.EMPNO,
              },
            }))
          );
        }
      })
      .catch((err) => {
        console.error("Failed to load master data", err);
      });
  }, []);

  // Function to load period config and attendance LOP for a specific month and year
  const loadPeriod = async (month: number, year: number) => {
    setPeriodLoading(true);
    try {
      const res = await getCurrentPayPeriod({ month, year });
      if (res.success) {
        setPayslipMonth(res.month);
        setPayslipYear(res.year);
        setPayslipTotalDays(res.totalDays);
        setPayslipLopMap(res.lopByEmpNo ?? {});
        setOtHoursMap((res as any).otHoursByEmpNo ?? {});
        setAdvanceMap((res as any).advanceByEmpNo ?? {});
        setOtEligibleMap(res.otEligibleByEmpNo ?? {});
        setDayBreakdownMap(res.dayBreakdownByEmpNo ?? {});
        setLeaveMap(res.leaveByEmpNo ?? {});
        setStructureMap((res as any).structureByEmpNo ?? {});
        setPayPolicy((res as any).payPolicy);
        setHourlyRateMap((res as any).hourlyRateByEmpNo ?? {});
        setScopeDepartments(((res as any).scopeDepartments ?? []) as string[]);
        setEsiRates((res as any).esiRates);

        // Pre-fill worked days from totalDays - lop, or suggestedWorkedDays if employee exited
        const worked: Record<string, number> = {};
        const suggested = (res as any).suggestedWorkedDays ?? {};
        masterData.forEach((m) => {
          if (suggested[m.id] !== undefined) {
            worked[m.id] = suggested[m.id];
          } else {
            const lop = (res.lopByEmpNo ?? {})[m.id] || 0;
            worked[m.id] = Math.max(0, res.totalDays - lop);
          }
        });
        setWorkedDaysMap(worked);
      }
    } catch (err) {
      console.error("Failed to load pay period", err);
      notify.error("Could not load pay period data.");
    } finally {
      setPeriodLoading(false);
    }
  };

  // Initial load: current period
  useEffect(() => {
    const now = new Date();
    loadPeriod(now.getMonth() + 1, now.getFullYear());
  }, []);

  // Keep the figures in step with attendance: reload when the window comes back into view,
  // and every minute, so a reconcile or a correction shows up without a manual refresh.
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden && payslipMonth && payslipYear) loadPeriod(payslipMonth, payslipYear);
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.clearInterval(timer);
    };
  }, [payslipMonth, payslipYear]);

  // When masterData loads, ensure workedDaysMap has entries
  useEffect(() => {
    if (masterData.length > 0 && payslipTotalDays > 0) {
      setWorkedDaysMap((prev) => {
        const next = { ...prev };
        let updated = false;
        masterData.forEach((m) => {
          if (next[m.id] === undefined) {
            const lop = payslipLopMap[m.id] || 0;
            next[m.id] = Math.max(0, payslipTotalDays - lop);
            updated = true;
          }
        });
        return updated ? next : prev;
      });
    }
  }, [masterData, payslipTotalDays, payslipLopMap]);

  // Load history when requested
  const loadPayslipHistory = async (month: number, year: number) => {
    setPayslipHistoryLoading(true);
    try {
      const res = await getPayslipsByMonth(month, year);
      if (res.success) {
        setPayslipHistory(res.data);
      }
    } catch (e) {
      console.error("Failed to load payslip history:", e);
    } finally {
      setPayslipHistoryLoading(false);
    }
  };

  // Month navigation handlers
  const handlePrevMonth = () => {
    const prev = new Date(payslipYear, payslipMonth - 2, 1);
    const m = prev.getMonth() + 1;
    const y = prev.getFullYear();
    loadPeriod(m, y);
    if (payslipShowHistory) loadPayslipHistory(m, y);
  };

  const handleNextMonth = () => {
    const next = new Date(payslipYear, payslipMonth, 1);
    const m = next.getMonth() + 1;
    const y = next.getFullYear();
    loadPeriod(m, y);
    if (payslipShowHistory) loadPayslipHistory(m, y);
  };

  const handleMonthPicker = (val: string) => {
    if (!val) return;
    const [yStr, mStr] = val.split("-");
    const y = parseInt(yStr, 10);
    const m = parseInt(mStr, 10);
    if (!isNaN(y) && !isNaN(m)) {
      loadPeriod(m, y);
      if (payslipShowHistory) loadPayslipHistory(m, y);
    }
  };

  const handleJumpToCurrent = () => {
    const now = new Date();
    loadPeriod(now.getMonth() + 1, now.getFullYear());
    if (payslipShowHistory) loadPayslipHistory(now.getMonth() + 1, now.getFullYear());
  };

  const handleJumpToPrevious = () => {
    const now = new Date();
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    loadPeriod(prev.getMonth() + 1, prev.getFullYear());
    if (payslipShowHistory) loadPayslipHistory(prev.getMonth() + 1, prev.getFullYear());
  };

  // Sync worked days and LOP days
  const handleWorkedDaysChange = (empId: string, days: number, totalDays: number) => {
    const safeDays = Math.max(0, Math.min(totalDays, days));
    setWorkedDaysMap((prev) => ({ ...prev, [empId]: safeDays }));
    setPayslipLopMap((prev) => ({ ...prev, [empId]: Math.max(0, totalDays - safeDays) }));
  };

  const handleLopDaysChange = (empId: string, lop: number, totalDays: number) => {
    const safeLop = Math.max(0, Math.min(totalDays, lop));
    setPayslipLopMap((prev) => ({ ...prev, [empId]: safeLop }));
    setWorkedDaysMap((prev) => ({ ...prev, [empId]: Math.max(0, totalDays - safeLop) }));
  };

  const handleOtHoursChange = (empId: string, hours: number) => {
    setOtHoursMap((prev) => ({ ...prev, [empId]: Math.max(0, hours) }));
  };

  const handleAdvanceChange = (empId: string, adv: number) => {
    setAdvanceMap((prev) => ({ ...prev, [empId]: Math.max(0, adv) }));
  };

  // Eligible employees (with CTC > 0)
  const payslipEligibleEmployees = useMemo(() => {
    return masterData.filter((r) => {
      const ctc = Number(r.ctcPA || 0);
      if (ctc <= 0) return false;
      // Contract workers get an attendance sheet only, never a payslip.
      if (r.form.employmentType === "CONTRACTOR_LABOR" || (r.form as any).contractorId) return false;
      // Payroll runs only for the departments in scope (Policy Configuration); blank means everyone.
      if (scopeDepartments.length > 0 && !scopeDepartments.some((s) => s.toLowerCase() === String(r.form.department ?? "").trim().toLowerCase())) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = (r.form.name || "").toLowerCase().includes(q);
        const matchEmpNo = r.id.toLowerCase().includes(q);
        const matchDept = (r.form.department || "").toLowerCase().includes(q);
        return matchName || matchEmpNo || matchDept;
      }
      return true;
    });
  }, [masterData, searchQuery]);

  // Everything the calculator needs beyond CTC: PF rule from Policy Configuration, overtime
  // eligibility, and this month's day breakdown and leave account from attendance.
  const payslipOptionsFor = (empId: string, otHours: number, advanceDeduction: number): PayslipExtraOptions => ({
    otHours,
    advanceDeduction,
    overtimeEligible: !!otEligibleMap[empId],
    pfPolicy: ctcPolicy.pf,
    ctcPolicy,
    payPolicy,
    esiRates,
    overtimeHourlyRate: hourlyRateMap[empId],
    dayBreakdown: dayBreakdownMap[empId],
    leave: leaveMap[empId],
    structure: structureMap[empId],
  });

  // Construct payslip payload for an employee
  const buildEmployeePayslipPayload = (record: MasterRecord, customMonth?: number, customYear?: number) => {
    const activeMonth = customMonth ?? payslipMonth;
    const activeYear = customYear ?? payslipYear;
    const ctcVal = Number(record.ctcPA || 0);
    const totalDays = customMonth ? new Date(activeYear, activeMonth, 0).getDate() : (payslipTotalDays || 30);
    const workedDays = workedDaysMap[record.id] ?? Math.max(0, totalDays - (payslipLopMap[record.id] || 0));
    const lopDays = Math.max(0, totalDays - workedDays);
    const otHours = otHoursMap[record.id] || 0;
    const advanceDeduction = advanceMap[record.id] || 0;

    const result = calculatePayslip(
      ctcVal,
      totalDays,
      lopDays,
      {
        empNo: record.id,
        employeeName: record.form.name || "Employee",
        designation: record.form.designation || "N/A",
        department: record.form.department || "N/A",
        employmentType: record.form.employmentType,
      },
      activeMonth,
      activeYear,
      payslipOptionsFor(record.id, otHours, advanceDeduction)
    );

    return {
      result,
      payslipData: {
        ...result,
        employeeCode: result.empNo,
        employeeName: result.employeeName,
        dateOfJoining:
          (record.form as any)?.employment?.[0]?.doj ||
          (record.savedAt ? new Date(record.savedAt).toLocaleDateString("en-GB") : "-"),
        designation: result.designation,
        department: result.department,
        workingDays: totalDays,
        totalDays,
        paidDays: workedDays,
        lopDays,
        bankName: (record.form as any)?.bankName || "-",
        bankAccount: (record.form as any)?.bankAccountNumber || "-",
        uan: (record.form as any)?.uanNumber || "-",
        pan: (record.form as any)?.panNo || "-",
        payMonth: activeMonth,
        payYear: activeYear,
        advance: advanceDeduction,
        advanceDeduction,
        otHours,
        overtime: result.overtime,
        // Full month earnings with loss of pay as a deduction (same figures the server stores).
        fullBasic: result.fullMonthly.basicSalary,
        fullHra: result.fullMonthly.hra,
        fullConveyance: result.fullMonthly.conveyance,
        fullMedical: result.fullMonthly.medicalAllowance,
        fullFlexi: result.fullMonthly.flexiAllowance,
        lopAmount: Math.max(0, (result.fullMonthly.basicSalary + result.fullMonthly.hra + result.fullMonthly.conveyance + result.fullMonthly.medicalAllowance + result.fullMonthly.flexiAllowance) - (result.basicSalary + result.hra + result.conveyance + result.medicalAllowance + result.flexiAllowance)),
      },
    };
  };

  // Preview Payslip
  const handleOpenPreview = (record: MasterRecord) => {
    const ctcVal = Number(record.ctcPA || 0);
    if (ctcVal <= 0) {
      notify.error("CTC not configured for this employee.");
      return;
    }
    const { payslipData } = buildEmployeePayslipPayload(record);
    const html = buildPayslipHtml(payslipData);
    setPreviewPayslipData(payslipData);
    setPreviewHtml(html);
  };

  // Print iframe content
  const handlePrintPreview = () => {
    if (previewIframeRef.current?.contentWindow) {
      previewIframeRef.current.contentWindow.focus();
      previewIframeRef.current.contentWindow.print();
    }
  };

  // Download PDF from preview
  const handleDownloadPreviewPdf = () => {
    if (!previewPayslipData || !previewHtml) return;
    const fname = `${previewPayslipData.employeeCode}_Payslip_${formatPayMonth(payslipMonth, payslipYear)}.pdf`;
    downloadHtmlAsPdf(previewHtml, fname);
    notify.success(`Downloading ${fname}`);
  };

  // Generate & Save Single Payslip
  const handleGeneratePayslipNew = async (record: MasterRecord) => {
    if (!payslipMonth || !payslipYear || !payslipTotalDays) return;
    const ctcVal = Number(record.ctcPA || 0);
    if (ctcVal <= 0) {
      notify.error("CTC not set for this employee. Please configure CTC first.");
      return;
    }

    setPayslipGenerating(record.id);
    try {
      const { result, payslipData } = buildEmployeePayslipPayload(record);
      const fname = `${result.empNo}_Payslip_${formatPayMonth(payslipMonth, payslipYear)}.pdf`;
      await downloadHtmlAsPdf(buildPayslipHtml(payslipData), fname);
      await apiGeneratePayslip(result);
      notify.success(`Payslip generated for ${result.employeeName} (${formatPayMonth(payslipMonth, payslipYear)})`);
      await loadPayslipHistory(payslipMonth, payslipYear);
    } catch (e: any) {
      console.error("Failed to save payslip:", e);
      notify.error(e.message || "Payslip downloaded, but failed to save record to database");
    } finally {
      setPayslipGenerating(null);
    }
  };

  // Bulk Generate Payslips
  const handleBulkGeneratePayslips = async () => {
    if (!payslipMonth || !payslipYear || !payslipTotalDays) return;
    if (payslipEligibleEmployees.length === 0) {
      notify.error("No eligible employees with CTC configured.");
      return;
    }

    setPayslipGenerating("bulk");
    try {
      const payslips = payslipEligibleEmployees.map((record) => {
        const { result } = buildEmployeePayslipPayload(record);
        return result;
      });

      const res = await generateBulkPayslips(payslips);
      notify.success(
        `Generated ${res.generated} payslips for ${formatPayMonth(payslipMonth, payslipYear)}${
          res.failed > 0 ? ` (${res.failed} failed)` : ""
        }`
      );
      await loadPayslipHistory(payslipMonth, payslipYear);
    } catch (e: any) {
      console.error("Bulk payslip generation failed:", e);
      notify.error(e.message || "Failed to generate bulk payslips");
    } finally {
      setPayslipGenerating(null);
    }
  };

  // View Saved Payslip from History
  const handleViewSavedPayslip = (p: PayslipData) => {
    const payslipData = {
      ...p,
      employeeCode: p.empNo,
      employeeName: p.employeeName,
      dateOfJoining: "-",
      designation: p.designation || "N/A",
      department: p.department || "N/A",
      workingDays: p.totalDays,
      totalDays: p.totalDays,
      paidDays: p.paidDays,
      lopDays: p.lopDays,
      bankName: "-",
      bankAccount: "-",
      uan: "-",
      pan: "-",
      payMonth: p.payMonth,
      payYear: p.payYear,
    };
    const html = buildPayslipHtml(payslipData);
    setPreviewPayslipData(payslipData);
    setPreviewHtml(html);
  };

  // Available past 12 months for multi-month ZIP export
  const availableMonths = useMemo(() => {
    const list: { month: number; year: number; label: string }[] = [];
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const m = d.getMonth() + 1;
      const y = d.getFullYear();
      list.push({ month: m, year: y, label: formatPayMonth(m, y) });
    }
    return list;
  }, []);

  // Export Multi-Month Payslips into a structured ZIP archive
  const handleExportMultiMonthZip = async () => {
    if (selectedZipMonths.length === 0) {
      notify.error("Please select at least one month to export.");
      return;
    }
    if (payslipEligibleEmployees.length === 0) {
      notify.error("No eligible employees with CTC configured.");
      return;
    }

    setZipProgress("Starting export...");
    try {
      const zip = new JSZip();

      for (let mIdx = 0; mIdx < selectedZipMonths.length; mIdx++) {
        const item = selectedZipMonths[mIdx];
        const mLabel = item.label || formatPayMonth(item.month, item.year);
        setZipProgress(`Processing ${mLabel} (${mIdx + 1}/${selectedZipMonths.length})...`);

        for (const record of payslipEligibleEmployees) {
          const rawName = record.form.name || "Employee";
          const cleanName = rawName.replace(/[^a-zA-Z0-9_\- ]/g, "").trim().replace(/\s+/g, "_");
          const folderName = `${record.id}_${cleanName}`;
          const { payslipData } = buildEmployeePayslipPayload(record, item.month, item.year);
          const html = buildPayslipHtml(payslipData);
          const pdfBlob = await renderHtmlToPdfBlob(html);

          zip.folder(folderName)?.file(`${cleanName}_Payslip_${mLabel.replace(/\s+/g, "_")}.pdf`, pdfBlob);
        }
      }

      setZipProgress("Packaging ZIP file...");
      const zipBlob = await zip.generateAsync({ type: "blob" });
      const downloadUrl = URL.createObjectURL(zipBlob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `Payslips_Bundle_${Date.now()}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(downloadUrl);

      notify.success("Multi-month payslips ZIP exported successfully!");
      setIsZipModalOpen(false);
    } catch (err: any) {
      console.error("ZIP export failed:", err);
      notify.error(err.message || "Failed to export ZIP archive");
    } finally {
      setZipProgress(null);
    }
  };

  return (
    <PageContainer title="Salary & Payroll">
      <div className="bg-card rounded-card p-6 space-y-6">
        {/* Header & Controls Bar */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-col @md:flex-row @md:items-center justify-between gap-4">
            <div>
              <h3 className="text-section font-bold text-foreground">
                Monthly Pay Slip Generation
              </h3>
              <p className="text-caption text-muted-foreground mt-0.5">
                Generate, customize pro-rated days, and export verified payslips based on attendance.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant={payslipShowHistory ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setPayslipShowHistory(!payslipShowHistory);
                  if (!payslipShowHistory && payslipMonth && payslipYear) {
                    loadPayslipHistory(payslipMonth, payslipYear);
                  }
                }}
                className="h-8 gap-1.5 text-caption font-medium"
              >
                <Eye className="w-3.5 h-3.5" /> {payslipShowHistory ? "Hide History" : "View History"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const now = new Date();
                  const m1 = { month: now.getMonth() + 1, year: now.getFullYear(), label: formatPayMonth(now.getMonth() + 1, now.getFullYear()) };
                  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
                  const m2 = { month: prevDate.getMonth() + 1, year: prevDate.getFullYear(), label: formatPayMonth(prevDate.getMonth() + 1, prevDate.getFullYear()) };
                  setSelectedZipMonths([m1, m2]);
                  setIsZipModalOpen(true);
                }}
                className="h-8 gap-1.5 text-caption font-semibold border-orange-500/40 text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/20"
                title="Export multi-month payslips grouped by employee into a ZIP archive"
              >
                <Download className="w-3.5 h-3.5" /> Export Multi-Month (ZIP)
              </Button>
              <Button write
                size="sm"
                onClick={handleBulkGeneratePayslips}
                disabled={periodLoading || payslipGenerating === "bulk" || payslipEligibleEmployees.length === 0}
                className="h-8 gap-1.5 text-caption font-semibold text-white"
              >
                {payslipGenerating === "bulk" ? "Generating…" : (
                  <>
                    <Banknote className="w-3.5 h-3.5" /> Generate All Payslips
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Month Selector Bar with Arrows, Month Picker, and Quick Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-muted/40 rounded-field border border-border">
            <div className="flex flex-wrap items-center gap-2">
              {/* Previous / Next Month Switcher */}
              <div className="flex items-center bg-card rounded-md border border-border px-1 py-0.5 shadow-sm">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-foreground"
                  onClick={handlePrevMonth}
                  title="Previous Month"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="px-3 text-body font-bold min-w-[140px] text-center select-none text-foreground">
                  {formatPayMonth(payslipMonth, payslipYear)}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-foreground"
                  onClick={handleNextMonth}
                  title="Next Month"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>

              {/* Month & Year Input */}
              <div className="flex items-center gap-1.5 bg-card rounded-md border border-border px-2 py-1">
                <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                <input
                  type="month"
                  value={`${payslipYear}-${String(payslipMonth).padStart(2, "0")}`}
                  onChange={(e) => handleMonthPicker(e.target.value)}
                  className="h-6 text-caption font-medium bg-transparent border-0 outline-none text-foreground cursor-pointer"
                />
              </div>

              {/* Quick Jump Buttons */}
              <Button
                size="xs"
                variant="outline"
                onClick={handleJumpToPrevious}
                className="h-8 text-caption font-medium"
              >
                Last Month
              </Button>
              <Button
                size="xs"
                variant="outline"
                onClick={handleJumpToCurrent}
                className="h-8 text-caption font-medium"
              >
                Current Month
              </Button>
            </div>

            {/* Total Days & Search Bar */}
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="text-caption px-2.5 py-1 font-mono">
                {payslipTotalDays} Calendar Days
              </Badge>
              <div className="relative w-56">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search name, EMPNO..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 h-8 text-caption bg-card"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Master Payroll Table - Clean Neutral Styling (No red/green row highlighting) */}
        <div className="bg-card rounded-card border border-border overflow-hidden">
          <div className="overflow-x-auto min-w-0">
            <table className="w-full text-caption">
              <thead>
                <tr className="bg-table-header border-b border-border">
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap">EMPNO</th>
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap">Employee Name</th>
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap">Designation</th>
                  <th className="px-4 py-2.5 text-right text-muted-foreground font-semibold whitespace-nowrap">Monthly Gross</th>
                  <th className="px-4 py-2.5 text-center text-muted-foreground font-semibold whitespace-nowrap">Days in Month</th>
                  <th className="px-4 py-2.5 text-center text-muted-foreground font-semibold whitespace-nowrap" title="Days actually worked/payable (e.g. 9 for mid-month exit)">
                    Paid Days
                  </th>
                  <th className="px-4 py-2.5 text-center text-muted-foreground font-semibold whitespace-nowrap" title="Weekly-off work (arrears) used first against days lost">Arrears used</th>
                  <th className="px-4 py-2.5 text-center text-muted-foreground font-semibold whitespace-nowrap" title="Then earned leave: days adjusted from the leave balance">Leave adjusted</th>
                  <th className="px-4 py-2.5 text-center text-muted-foreground font-semibold whitespace-nowrap" title="Days lost after arrears and leave. Pay is reduced for these only.">LOP Days</th>
                  <th className="px-4 py-2.5 text-right text-muted-foreground font-semibold whitespace-nowrap">Net Payable</th>
                  <th className="px-4 py-2.5 text-center text-muted-foreground font-semibold whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {periodLoading ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-12 text-center text-muted-foreground">
                      <div className="flex items-center justify-center gap-2">
                        <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                        <span>Loading payroll period data...</span>
                      </div>
                    </td>
                  </tr>
                ) : payslipEligibleEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-12 text-center text-muted-foreground">
                      <div className="flex flex-col items-center gap-2">
                        <DollarSign className="w-8 h-8 text-muted" />
                        <p className="font-medium text-body">No employees with CTC set</p>
                        <p className="text-caption">Configure annual salary in Employee Master first.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  payslipEligibleEmployees.map((record) => {
                    const ctcVal = Number(record.ctcPA || 0);
                    const totalDays = payslipTotalDays || 30;
                    const workedDays = workedDaysMap[record.id] ?? Math.max(0, totalDays - (payslipLopMap[record.id] || 0));
                    const lopDays = Math.max(0, totalDays - workedDays);
                    const otHours = otHoursMap[record.id] || 0;
                    const advanceDeduction = advanceMap[record.id] || 0;

                    const result = calculatePayslip(
                      ctcVal,
                      totalDays,
                      lopDays,
                      {
                        empNo: record.id,
                        employeeName: record.form.name || "Employee",
                        designation: record.form.designation || "N/A",
                        department: record.form.department || "N/A",
                        employmentType: record.form.employmentType,
                      },
                      payslipMonth,
                      payslipYear,
                      payslipOptionsFor(record.id, otHours, advanceDeduction)
                    );

                    const existingPayslip = payslipHistory.find((p) => p.empNo === record.id);
                    const isProrated = workedDays < totalDays;

                    return (
                      <tr key={record.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-3 font-mono font-bold text-primary">{record.id}</td>
                        <td className="px-4 py-3">
                          <div className="text-body font-medium text-foreground">{record.form.name || "-"}</div>
                          <div className="text-caption text-muted-foreground">{record.form.department || ""}</div>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{record.form.designation || "-"}</td>
                        <td className="px-4 py-3 text-right font-medium font-mono text-foreground">
                          ₹{result.fullMonthly.grossEarnings.toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-3 text-center text-muted-foreground font-mono">
                          {totalDays}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <input
                            type="number"
                            min={0}
                            max={totalDays}
                            step={0.5}
                            value={workedDays}
                            onChange={(e) =>
                              handleWorkedDaysChange(record.id, Number(e.target.value) || 0, totalDays)
                            }
                            className="w-16 text-center text-caption font-bold border border-border rounded-field px-2 py-1 bg-background text-foreground focus:ring-1 focus:ring-primary focus:outline-none"
                            title="Paid days = total days minus LOP. Worked days (present), weekly offs, holidays and leave all count as paid. Set this for employees who left or joined mid-month."
                          />
                        </td>
                        <td className="px-4 py-3 text-center font-mono text-muted-foreground">{dayBreakdownMap[record.id]?.arrearsAdjusted ?? 0}</td>
                        <td className="px-4 py-3 text-center font-mono text-muted-foreground">{dayBreakdownMap[record.id]?.leaveAdjusted ?? 0}</td>
                        <td className="px-4 py-3 text-center">
                          <input
                            type="number"
                            min={0}
                            max={totalDays}
                            step={0.5}
                            value={lopDays}
                            onChange={(e) =>
                              handleLopDaysChange(record.id, Number(e.target.value) || 0, totalDays)
                            }
                            className="w-16 text-center text-caption font-bold border border-border rounded-field px-2 py-1 bg-background text-foreground focus:ring-1 focus:ring-primary focus:outline-none"
                            title="Loss of Pay (LOP) Days deducted from salary."
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="text-body font-bold font-mono text-foreground">
                            ₹{result.netPayable.toLocaleString("en-IN")}
                          </div>
                          {isProrated && (
                            <div className="text-caption text-muted-foreground font-mono">
                              Prorated ({workedDays}/{totalDays}d)
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => handleOpenPreview(record)}
                              className="h-7 px-2 text-caption gap-1 font-medium"
                              title="Preview Payslip"
                            >
                              <Eye className="w-3.5 h-3.5" /> Preview
                            </Button>
                            {existingPayslip && (
                              <span
                                className="text-caption text-muted-foreground font-medium"
                                title={`Generated on ${new Date(existingPayslip.generatedAt || "").toLocaleDateString("en-GB")}`}
                              >
                                <Check className="w-3.5 h-3.5 inline text-primary" />
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <PayslipMailPanel month={payslipMonth} year={payslipYear} />

        {/* Overtime: only for staff flagged for it in Employee Master, shown apart from the payroll table */}
        {payslipEligibleEmployees.some((r) => otEligibleMap[r.id]) && (
          <div className="bg-card rounded-card border border-border overflow-hidden mt-6">
            <div className="px-4 py-3 border-b border-border">
              <h4 className="text-body font-bold text-foreground">Overtime</h4>
              <p className="text-caption text-muted-foreground">
                Paid only to staff flagged for overtime. Type hours as H.MM: 1.30 is 1 hour 30 minutes.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-caption">
                <thead>
                  <tr className="bg-table-header border-b border-border">
                    <th className="px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap">EMPNO</th>
                    <th className="px-4 py-2.5 text-left text-muted-foreground font-semibold whitespace-nowrap">Employee Name</th>
                    <th className="px-4 py-2.5 text-center text-muted-foreground font-semibold whitespace-nowrap">OT Hours (H.MM)</th>
                    <th className="px-4 py-2.5 text-right text-muted-foreground font-semibold whitespace-nowrap">OT Pay</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {payslipEligibleEmployees
                    .filter((record) => otEligibleMap[record.id])
                    .map((record) => {
                      const totalDays = payslipTotalDays || 30;
                      const workedDays = workedDaysMap[record.id] ?? Math.max(0, totalDays - (payslipLopMap[record.id] || 0));
                      const lopDays = Math.max(0, totalDays - workedDays);
                      const otHours = otHoursMap[record.id] || 0;
                      const result = calculatePayslip(
                        Number(record.ctcPA || 0),
                        totalDays,
                        lopDays,
                        {
                          empNo: record.id,
                          employeeName: record.form.name || "Employee",
                          designation: record.form.designation || "N/A",
                          department: record.form.department || "N/A",
                          employmentType: record.form.employmentType,
                        },
                        payslipMonth,
                        payslipYear,
                        payslipOptionsFor(record.id, otHours, advanceMap[record.id] || 0)
                      );
                      return (
                        <tr key={record.id} className="hover:bg-muted/30 transition-colors">
                          <td className="px-4 py-3 font-mono font-bold text-primary">{record.id}</td>
                          <td className="px-4 py-3 font-medium text-foreground">{record.form.name || "-"}</td>
                          <td className="px-4 py-3 text-center">
                            <HmInput value={otHours} onCommit={(hours) => handleOtHoursChange(record.id, hours)} />
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-medium whitespace-nowrap">
                            {result.overtime > 0 ? (
                              <span className="text-emerald-600 font-bold">₹{result.overtime.toLocaleString("en-IN")}</span>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* History Section */}
        {payslipShowHistory && (
          <div className="bg-card rounded-card border border-border p-6 mt-6">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-body font-bold text-foreground">
                Generated Payslips - {formatPayMonth(payslipMonth, payslipYear)}
              </h4>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => loadPayslipHistory(payslipMonth, payslipYear)}
                className="h-7 text-caption gap-1"
              >
                <RefreshCw className="h-3 w-3" /> Refresh
              </Button>
            </div>

            {payslipHistoryLoading ? (
              <div className="text-center py-8 text-muted-foreground text-body">Loading history...</div>
            ) : payslipHistory.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-body">
                No payslips generated for {formatPayMonth(payslipMonth, payslipYear)} yet.
              </div>
            ) : (
              <div className="overflow-x-auto min-w-0">
                <table className="w-full text-caption">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="px-3 py-2 text-left font-bold">EMPNO</th>
                      <th className="px-3 py-2 text-left font-bold">Name</th>
                      <th className="px-3 py-2 text-center font-bold">Worked / Total</th>
                      <th className="px-3 py-2 text-center font-bold">LOP</th>
                      <th className="px-3 py-2 text-right font-bold">Gross</th>
                      <th className="px-3 py-2 text-right font-bold">Deductions</th>
                      <th className="px-3 py-2 text-right font-bold">Net Payable</th>
                      <th className="px-3 py-2 text-center font-bold">Generated</th>
                      <th className="px-3 py-2 text-center font-bold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {payslipHistory.map((p) => (
                      <tr key={p.id} className="hover:bg-muted/30">
                        <td className="px-3 py-2 font-mono font-bold text-primary">{p.empNo}</td>
                        <td className="px-3 py-2 font-medium text-foreground">{p.employeeName}</td>
                        <td className="px-3 py-2 text-center font-mono">
                          {p.paidDays}/{p.totalDays}
                        </td>
                        <td className="px-3 py-2 text-center font-mono">
                          {p.lopDays || 0}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          ₹{Math.round(p.grossEarnings).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          ₹{Math.round(p.totalDeductions).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-foreground">
                          ₹{Math.round(p.netPayable).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-2 text-center text-muted-foreground font-mono">
                          {p.generatedAt ? new Date(p.generatedAt).toLocaleDateString("en-GB") : "-"}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => handleViewSavedPayslip(p)}
                            className="h-6 px-2 text-caption gap-1"
                          >
                            <Eye className="w-3 h-3" /> View
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Interactive Payslip Preview Dialog */}
      <Dialog open={!!previewPayslipData} onOpenChange={(open) => !open && setPreviewPayslipData(null)}>
        <DialogContent
          resizable
          resizeKey="global-erp.payslip.preview.width"
          defaultWidth={840}
          minWidth={600}
          className="max-h-[95vh] flex flex-col p-0 overflow-hidden"
        >
          <DialogHeader className="p-4 border-b border-border flex flex-row items-center justify-between">
            <DialogTitle className="text-body font-bold text-foreground">
              Payslip Preview - {previewPayslipData?.employeeName} ({formatPayMonth(payslipMonth, payslipYear)})
            </DialogTitle>
            <div className="flex items-center gap-2 pr-6">
              <Button size="sm" variant="outline" onClick={handlePrintPreview} disabled={!previewPdfUrl} className="h-8 gap-1.5">
                <Printer className="h-3.5 w-3.5" /> Print
              </Button>
              <Button write size="sm" onClick={handleSendPreviewMail} disabled={previewSending || !previewPdfUrl} className="h-8 gap-1.5 text-white">
                <Send className="h-3.5 w-3.5" /> {previewSending ? "Sending..." : "Send payslip"}
              </Button>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-auto p-4 bg-muted/20 flex justify-center">
            {previewPdfUrl ? (
              <iframe
                ref={previewIframeRef}
                src={previewPdfUrl}
                title="Payslip Preview"
                className="w-full h-[78vh] max-w-[820px] border border-border shadow-md rounded bg-white"
              />
            ) : (
              <div className="text-body text-muted-foreground py-24">{previewPdfError ?? "Drawing the payslip..."}</div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Multi-Month Export to ZIP Modal */}
      <Dialog open={isZipModalOpen} onOpenChange={(open) => !zipProgress && setIsZipModalOpen(open)}>
        <DialogContent defaultWidth={580} className="p-6">
          <DialogHeader className="pb-3 border-b border-border">
            <DialogTitle className="text-section font-bold text-foreground flex items-center gap-2">
              <Download className="w-5 h-5 text-orange-600" /> Export Multi-Month Payslips (ZIP)
            </DialogTitle>
            <p className="text-caption text-muted-foreground mt-1">
              Select the months you wish to batch-export. Each employee's payslips will be organized inside their own subfolder: <code className="text-primary font-mono text-xs">{"{EMPNO}_{EmployeeName}/{EmployeeName}_Payslip_{Month}_{Year}.pdf"}</code>.
            </p>
          </DialogHeader>

          <div className="py-4 space-y-4">
            {/* Quick Filter Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-caption font-semibold text-muted-foreground mr-1">Quick Select:</span>
              <Button
                size="xs"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setSelectedZipMonths(availableMonths)}
                disabled={!!zipProgress}
              >
                All 12 Months
              </Button>
              <Button
                size="xs"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setSelectedZipMonths(availableMonths.slice(0, 6))}
                disabled={!!zipProgress}
              >
                Last 6 Months
              </Button>
              <Button
                size="xs"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setSelectedZipMonths(availableMonths.slice(0, 2))}
                disabled={!!zipProgress}
              >
                Current &amp; Prev
              </Button>
              <Button
                size="xs"
                variant="ghost"
                className="h-7 text-xs text-muted-foreground"
                onClick={() => setSelectedZipMonths([])}
                disabled={!!zipProgress}
              >
                Clear
              </Button>
            </div>

            {/* Checkbox grid for months */}
            <div className="grid grid-cols-2 @md:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto p-2 border border-border rounded-lg bg-muted/20">
              {availableMonths.map((m) => {
                const isChecked = selectedZipMonths.some(
                  (sm) => sm.month === m.month && sm.year === m.year
                );
                return (
                  <label
                    key={`${m.year}-${m.month}`}
                    className={`flex items-center gap-2.5 p-2 rounded-md border text-caption font-medium cursor-pointer transition-colors ${
                      isChecked
                        ? "bg-primary/10 border-primary/40 text-foreground"
                        : "bg-card border-border text-muted-foreground hover:bg-muted/40"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={!!zipProgress}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedZipMonths((prev) => [...prev, m]);
                        } else {
                          setSelectedZipMonths((prev) =>
                            prev.filter((sm) => !(sm.month === m.month && sm.year === m.year))
                          );
                        }
                      }}
                      className="rounded border-border text-primary focus:ring-primary h-4 w-4 cursor-pointer"
                    />
                    <span>{m.label}</span>
                  </label>
                );
              })}
            </div>

            {/* Progress & Status */}
            {zipProgress && (
              <div className="p-3 bg-orange-500/10 border border-orange-500/20 rounded-md flex items-center gap-3">
                <RefreshCw className="h-4 w-4 animate-spin text-orange-600" />
                <span className="text-caption font-medium text-orange-800 dark:text-orange-200">
                  {zipProgress}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-border">
            <span className="text-caption text-muted-foreground">
              {selectedZipMonths.length} month(s) selected ({payslipEligibleEmployees.length} employees)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsZipModalOpen(false)}
                disabled={!!zipProgress}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleExportMultiMonthZip}
                disabled={!!zipProgress || selectedZipMonths.length === 0}
                className="gap-1.5 font-semibold bg-orange-600 hover:bg-orange-700 text-white"
              >
                <Download className="w-3.5 h-3.5" />
                {zipProgress ? "Exporting..." : "Download ZIP"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}

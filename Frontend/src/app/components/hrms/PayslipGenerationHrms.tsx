import { useState, useEffect, useMemo } from "react";
import { FileText, Save, Eye, DollarSign, Check, Coins } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { buildPayslipHtml } from "../../utils/hrDocumentBuilders";
import { payslipApi } from "../../services/payslipApi";
import { formatPayMonth, calculatePayslip } from "../../utils/payslipCalculator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import {
  getEmployeesPaged,
  getPayslipsByMonth,
  generateBulkPayslips,
  generatePayslip as apiGeneratePayslip,
  PayslipData
} from "../../services/adminApi";
import { notify } from "../ui/notify";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const openPrintableWindow = (html: string) => {
  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  return true;
};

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

export default function PayslipGenerationHrms() {
  const now = new Date();
  
  // -- AUTO TAB STATE --
  const [masterData, setMasterData] = useState<MasterRecord[]>([]);
  const [payslipMonth, setPayslipMonth] = useState(now.getMonth() + 1);
  const [payslipYear, setPayslipYear] = useState(now.getFullYear());
  const [payslipTotalDays, setPayslipTotalDays] = useState(26);
  const [payslipLopMap, setPayslipLopMap] = useState<Record<string, number>>({});
  const [payslipGenerating, setPayslipGenerating] = useState<string | null>(null);
  const [payslipHistory, setPayslipHistory] = useState<PayslipData[]>([]);
  const [payslipShowHistory, setPayslipShowHistory] = useState(false);
  const [payslipHistoryLoading, setPayslipHistoryLoading] = useState(false);

  // -- MANUAL TAB STATE --
  const [payslipEmployeeCode, setPayslipEmployeeCode] = useState("");
  const [payslipEmployeeName, setPayslipEmployeeName] = useState("");
  const [payslipDateOfJoining, setPayslipDateOfJoining] = useState("");
  const [payslipDesignation, setPayslipDesignation] = useState("");
  const [payslipDepartment, setPayslipDepartment] = useState("");
  const [payslipWorkingDays, setPayslipWorkingDays] = useState(26);
  const [payslipLopDays, setPayslipLopDays] = useState(0);
  const [payslipBankName, setPayslipBankName] = useState("");
  const [payslipBankAccount, setPayslipBankAccount] = useState("");
  const [payslipUan, setPayslipUan] = useState("");
  const [payslipPan, setPayslipPan] = useState("");

  const [manualMonth, setManualMonth] = useState(now.getMonth() + 1);
  const [manualYear, setManualYear] = useState(now.getFullYear());

  const [payslipAnnualCtc, setPayslipAnnualCtc] = useState(0);
  const [payslipBasic, setPayslipBasic] = useState(0);
  const [payslipBasicYtd, setPayslipBasicYtd] = useState(0);
  const [payslipHra, setPayslipHra] = useState(0);
  const [payslipHraYtd, setPayslipHraYtd] = useState(0);
  const [payslipBonus, setPayslipBonus] = useState(0);
  const [payslipBonusYtd, setPayslipBonusYtd] = useState(0);
  const [payslipFlexi, setPayslipFlexi] = useState(0);
  const [payslipFlexiYtd, setPayslipFlexiYtd] = useState(0);
  const [payslipMedical, setPayslipMedical] = useState(0);
  const [payslipMedicalYtd, setPayslipMedicalYtd] = useState(0);

  const [payslipEsi, setPayslipEsi] = useState(0);
  const [payslipEsiYtd, setPayslipEsiYtd] = useState(0);
  const [payslipPt, setPayslipPt] = useState(0);
  const [payslipPtYtd, setPayslipPtYtd] = useState(0);
  const [payslipEpf, setPayslipEpf] = useState(0);
  const [payslipEpfYtd, setPayslipEpfYtd] = useState(0);
  const [payslipTds, setPayslipTds] = useState(0);
  const [payslipGratuity, setPayslipGratuity] = useState(0);
  const [payslipGratuityYtd, setPayslipGratuityYtd] = useState(0);

  const [payslipEmployerEpf, setPayslipEmployerEpf] = useState(0);
  const [payslipEmployerEpfYtd, setPayslipEmployerEpfYtd] = useState(0);
  const [payslipEmployerEsi, setPayslipEmployerEsi] = useState(0);
  const [payslipEmployerEsiYtd, setPayslipEmployerEsiYtd] = useState(0);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  useEffect(() => {
    getEmployeesPaged({ limit: 1000 }).then((res: any) => {
      if (res && res.success && res.data) {
        setMasterData(res.data.map((m: any) => ({
          id: m.EMPNO,
          candidateId: m.candidateId || undefined,
          savedAt: m.created_at || m.updated_at,
          ctcPA: m.ctcPA || m.formData?.ctcPA || m.formData?.annualCTC || "",
          ctcBreakdown: m.ctcBreakdown || m.formData?.ctcBreakdown || null,
          form: {
            ...m,
            employeeNumber: m.EMPNO,
          }
        })));
      }
    }).catch(err => {
      console.error("Failed to load master data", err);
    });
  }, []);

  const loadPayslipHistory = async (month: number, year: number) => {
    setPayslipHistoryLoading(true);
    try {
      const res = await getPayslipsByMonth(month, year);
      if (res.success) {
        setPayslipHistory(res.data);
        const lopMap: Record<string, number> = {};
        res.data.forEach((p: PayslipData) => { lopMap[p.empNo] = p.lopDays; });
        setPayslipLopMap(prev => ({ ...prev, ...lopMap }));
      }
    } catch (e) {
      console.error("Failed to load payslip history:", e);
    } finally {
      setPayslipHistoryLoading(false);
    }
  };

  const payslipEligibleEmployees = useMemo(() => {
    return masterData.filter(r => {
      const ctc = Number(r.ctcPA || 0);
      return ctc > 0;
    });
  }, [masterData]);

  const handleGeneratePayslipNew = async (record: MasterRecord) => {
    const ctcVal = Number(record.ctcPA || 0);
    if (ctcVal <= 0) {
      notify.error("CTC not set for this employee. Please set CTC first.");
      return;
    }

    const lopDays = payslipLopMap[record.id] || 0;
    const result = calculatePayslip(
      ctcVal,
      payslipTotalDays,
      lopDays,
      {
        empNo: record.id,
        employeeName: record.form.name || "Employee",
        designation: record.form.designation || "N/A",
        department: record.form.department || "N/A",
        employmentType: record.form.employmentType,
      },
      payslipMonth,
      payslipYear
    );

    const payslipData = {
      employeeCode: result.empNo,
      employeeName: result.employeeName,
      dateOfJoining: (record.form as any)?.employment?.[0]?.doj || (record.savedAt ? new Date(record.savedAt).toLocaleDateString("en-GB") : "—"),
      designation: result.designation,
      workingDays: result.totalDays,
      lopDays: result.lopDays,
      bankName: (record.form as any)?.bankName || "—",
      bankAccount: (record.form as any)?.accountNumber || "—",
      uan: (record.form as any)?.uanNo || "—",
      pan: (record.form as any)?.panNo || "—",
      payMonth: formatPayMonth(result.payMonth, result.payYear),
      earnings: [
        { name: "Basic Salary", amount: result.basicSalary, ytd: result.fullMonthly.basicSalary * payslipMonth },
        { name: "House Rent Allowance (HRA)", amount: result.hra, ytd: result.fullMonthly.hra * payslipMonth },
        { name: "Conveyance Allowance", amount: result.conveyance, ytd: result.fullMonthly.conveyance * payslipMonth },
        { name: "Medical Allowance", amount: result.medicalAllowance, ytd: result.fullMonthly.medicalAllowance * payslipMonth },
        { name: "Special / Flexi Allowance", amount: result.flexiAllowance, ytd: result.fullMonthly.flexiAllowance * payslipMonth },
      ],
      deductions: [
        { name: "Provident Fund (EPF)", amount: result.epf, ytd: result.fullMonthly.epf * payslipMonth },
        { name: "Professional Tax (PT)", amount: result.pt, ytd: result.fullMonthly.pt * payslipMonth },
        { name: "ESI Contribution", amount: result.esi, ytd: result.fullMonthly.esi * payslipMonth },
        { name: "TDS / Income Tax", amount: result.tds, ytd: result.fullMonthly.tds * payslipMonth },
      ],
      employerContributes: [
        { name: "Employer PF Contribution", amount: result.employerEpf, ytd: result.fullMonthly.employerEpf * payslipMonth },
        { name: "Employer ESI Contribution", amount: result.employerEsi, ytd: result.fullMonthly.employerEsi * payslipMonth },
      ],
    };
    openPrintableWindow(buildPayslipHtml(payslipData));

    setPayslipGenerating(record.id);
    try {
      await apiGeneratePayslip(result);
      notify.success(`Payslip generated for ${result.employeeName} — ${formatPayMonth(payslipMonth, payslipYear)}`);
      await loadPayslipHistory(payslipMonth, payslipYear);
    } catch (e: any) {
      console.error("Failed to save payslip:", e);
      notify.error(e.message || "Payslip printed but failed to save to database");
    } finally {
      setPayslipGenerating(null);
    }
  };

  const handleBulkGeneratePayslips = async () => {
    if (payslipEligibleEmployees.length === 0) {
      notify.error("No employees with CTC set.");
      return;
    }

    setPayslipGenerating("bulk");
    try {
      const payslips = payslipEligibleEmployees.map(record => {
        const ctcVal = Number(record.ctcPA || 0);
        const lopDays = payslipLopMap[record.id] || 0;
        return calculatePayslip(
          ctcVal,
          payslipTotalDays,
          lopDays,
          {
            empNo: record.id,
            employeeName: record.form.name || "Employee",
            designation: record.form.designation || "N/A",
            department: record.form.department || "N/A",
            employmentType: record.form.employmentType,
          },
          payslipMonth,
          payslipYear
        );
      });

      const res = await generateBulkPayslips(payslips);
      notify.success(`Generated ${res.generated} payslips for ${formatPayMonth(payslipMonth, payslipYear)}${res.failed > 0 ? ` (${res.failed} failed)` : ""}`);
      await loadPayslipHistory(payslipMonth, payslipYear);
    } catch (e: any) {
      console.error("Bulk payslip generation failed:", e);
      notify.error(e.message || "Failed to generate bulk payslips");
    } finally {
      setPayslipGenerating(null);
    }
  };

  const handleViewSavedPayslip = (p: PayslipData) => {
    const payslipData = {
      employeeCode: p.empNo,
      employeeName: p.employeeName,
      dateOfJoining: "—",
      designation: p.designation || "N/A",
      workingDays: p.totalDays,
      lopDays: p.lopDays,
      bankName: "—",
      bankAccount: "—",
      uan: "—",
      pan: "—",
      payMonth: formatPayMonth(p.payMonth, p.payYear),
      earnings: [
        { name: "Basic Salary", amount: p.basicSalary, ytd: 0 },
        { name: "House Rent Allowance (HRA)", amount: p.hra, ytd: 0 },
        { name: "Conveyance Allowance", amount: p.conveyance, ytd: 0 },
        { name: "Medical Allowance", amount: p.medicalAllowance, ytd: 0 },
        { name: "Special / Flexi Allowance", amount: p.flexiAllowance, ytd: 0 },
      ],
      deductions: [
        { name: "Provident Fund (EPF)", amount: p.epf, ytd: 0 },
        { name: "Professional Tax (PT)", amount: p.pt, ytd: 0 },
        { name: "ESI Contribution", amount: p.esi, ytd: 0 },
        { name: "TDS / Income Tax", amount: p.tds, ytd: 0 },
      ],
      employerContributes: [
        { name: "Employer PF Contribution", amount: p.employerEpf, ytd: 0 },
        { name: "Employer ESI Contribution", amount: p.employerEsi, ytd: 0 },
      ],
    };
    openPrintableWindow(buildPayslipHtml(payslipData));
  };

  const handlePayslipBasicChange = (val: number) => {
    setPayslipBasic(val);
    setPayslipHra(Math.round(val * 0.5));
    setPayslipEpf(Math.round(val * 0.12));
    setPayslipEmployerEpf(Math.round(val * 0.12));
    setPayslipGratuity(Math.round(val * 0.0481));
    setPayslipEsi(val > 21000 ? Math.round(val * 0.0075) : 0);
    setPayslipEmployerEsi(val > 21000 ? Math.round(val * 0.0325) : 0);
  };

  return (
    <PageContainer title="Salary & Payroll">
      <Tabs defaultValue="auto" className="space-y-6">
        <TabsList className="h-auto w-full sm:w-fit bg-slate-100 dark:bg-slate-900/80 p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:flex">
          <TabsTrigger 
            value="auto" 
            className="rounded-lg px-6 py-2.5 text-sm font-semibold data-[state=active]:bg-white dark:data-[state=active]:bg-[#010073] data-[state=active]:text-[#010073] dark:data-[state=active]:text-white data-[state=active]:shadow-sm transition-all"
          >
            Automated (From CTC)
          </TabsTrigger>
          <TabsTrigger 
            value="manual" 
            className="rounded-lg px-6 py-2.5 text-sm font-semibold data-[state=active]:bg-white dark:data-[state=active]:bg-[#010073] data-[state=active]:text-[#010073] dark:data-[state=active]:text-white data-[state=active]:shadow-sm transition-all"
          >
            Manual (Custom)
          </TabsTrigger>
        </TabsList>

        <TabsContent value="auto" className="space-y-6 mt-0">
          <div className="bg-card rounded-2xl shadow-sm border border-border p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-foreground">Monthly Pay Slip Generation</h3>
                <p className="text-xs text-muted-foreground">Select month, enter absent (LOP) days per employee, and generate payslips automatically from CTC.</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => { setPayslipShowHistory(!payslipShowHistory); if (!payslipShowHistory) loadPayslipHistory(payslipMonth, payslipYear); }}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${payslipShowHistory ? "bg-primary/10 text-primary border-primary/30" : "bg-card text-foreground border-border hover:border-primary"}`}
                >
                  <Eye className="w-3.5 h-3.5 inline mr-1" /> {payslipShowHistory ? "Hide" : "View"} History
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-4 bg-muted/50 rounded-xl p-4 border border-border">
              <div>
                <label className="block text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Month</label>
                <select
                  value={payslipMonth}
                  onChange={(e) => { setPayslipMonth(Number(e.target.value)); setPayslipLopMap({}); }}
                  className="bg-card border border-border rounded-lg px-3 py-2 text-sm font-semibold focus:ring-2 focus:ring-primary focus:outline-none"
                >
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {new Date(2026, i, 1).toLocaleString("default", { month: "long" })}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Year</label>
                <select
                  value={payslipYear}
                  onChange={(e) => { setPayslipYear(Number(e.target.value)); setPayslipLopMap({}); }}
                  className="bg-card border border-border rounded-lg px-3 py-2 text-sm font-semibold focus:ring-2 focus:ring-primary focus:outline-none"
                >
                  {[2024, 2025, 2026, 2027, 2028].map(y => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Working Days</label>
                <input
                  type="number"
                  value={payslipTotalDays}
                  onChange={(e) => setPayslipTotalDays(Math.max(1, Number(e.target.value)))}
                  min={1}
                  max={31}
                  className="bg-card border border-border rounded-lg px-3 py-2 text-sm font-semibold w-20 focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>
              <div className="flex-grow" />
              <div className="flex items-center gap-3">
                <div className="text-xs text-muted-foreground">
                  <span className="font-bold text-primary">{payslipEligibleEmployees.length}</span> employees with CTC
                </div>
                <button
                  onClick={handleBulkGeneratePayslips}
                  disabled={payslipGenerating === "bulk" || payslipEligibleEmployees.length === 0}
                  className="px-4 py-2 bg-primary hover:opacity-90 text-primary-foreground text-xs font-bold rounded-lg shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  {payslipGenerating === "bulk" ? (
                    <>Generating...</>
                  ) : (
                    <><Coins className="w-4 h-4" /> Generate All Payslips</>
                  )}
                </button>
              </div>
            </div>

            <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-muted border-b border-border">
                      <th className="px-4 py-3 text-left text-[11px] font-extrabold text-muted-foreground uppercase tracking-wider">EMPNO</th>
                      <th className="px-4 py-3 text-left text-[11px] font-extrabold text-muted-foreground uppercase tracking-wider">Employee Name</th>
                      <th className="px-4 py-3 text-left text-[11px] font-extrabold text-muted-foreground uppercase tracking-wider">Designation</th>
                      <th className="px-4 py-3 text-right text-[11px] font-extrabold text-muted-foreground uppercase tracking-wider">Annual CTC</th>
                      <th className="px-4 py-3 text-right text-[11px] font-extrabold text-muted-foreground uppercase tracking-wider">Monthly Gross</th>
                      <th className="px-4 py-3 text-center text-[11px] font-extrabold text-destructive uppercase tracking-wider">LOP Days</th>
                      <th className="px-4 py-3 text-center text-[11px] font-extrabold text-muted-foreground uppercase tracking-wider">Paid Days</th>
                      <th className="px-4 py-3 text-right text-[11px] font-extrabold text-emerald-600 uppercase tracking-wider">Net Payable</th>
                      <th className="px-4 py-3 text-center text-[11px] font-extrabold text-muted-foreground uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {payslipEligibleEmployees.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-12 text-center text-muted-foreground">
                          <div className="flex flex-col items-center gap-2">
                            <DollarSign className="w-8 h-8 text-muted" />
                            <p className="font-semibold text-sm">No employees with CTC set</p>
                            <p className="text-xs">You need to set annual salary for employees first.</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      payslipEligibleEmployees.map((record) => {
                        const ctcVal = Number(record.ctcPA || 0);
                        const lopDays = payslipLopMap[record.id] || 0;
                        const result = calculatePayslip(
                          ctcVal,
                          payslipTotalDays,
                          lopDays,
                          {
                            empNo: record.id,
                            employeeName: record.form.name || "Employee",
                            designation: record.form.designation || "N/A",
                            department: record.form.department || "N/A",
                            employmentType: record.form.employmentType,
                          },
                          payslipMonth,
                          payslipYear
                        );
                        const existingPayslip = payslipHistory.find(p => p.empNo === record.id);
                        const hasLop = lopDays > 0;

                        return (
                          <tr key={record.id} className={`hover:bg-muted/50 transition-colors ${hasLop ? "bg-destructive/10" : ""}`}>
                            <td className="px-4 py-3 text-xs font-bold text-primary">{record.id}</td>
                            <td className="px-4 py-3">
                              <div className="text-sm font-semibold text-foreground">{record.form.name || "—"}</div>
                              <div className="text-[10px] text-muted-foreground">{record.form.department || ""}</div>
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">{record.form.designation || "—"}</td>
                            <td className="px-4 py-3 text-xs text-right font-semibold text-foreground">
                              ₹{ctcVal.toLocaleString("en-IN")}
                            </td>
                            <td className="px-4 py-3 text-xs text-right font-semibold text-foreground">
                              ₹{result.fullMonthly.grossEarnings.toLocaleString("en-IN")}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <input
                                type="number"
                                min={0}
                                max={payslipTotalDays}
                                value={lopDays}
                                onChange={(e) => {
                                  const val = Math.max(0, Math.min(payslipTotalDays, Number(e.target.value) || 0));
                                  setPayslipLopMap(prev => ({ ...prev, [record.id]: val }));
                                }}
                                className={`w-16 text-center text-xs font-bold border rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-primary focus:outline-none ${hasLop ? "border-destructive bg-destructive/10 text-destructive" : "border-border bg-card text-foreground"}`}
                              />
                            </td>
                            <td className="px-4 py-3 text-center text-xs font-bold text-foreground">
                              {result.paidDays}/{payslipTotalDays}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span className={`text-sm font-bold ${hasLop ? "text-orange-600" : "text-emerald-600"}`}>
                                ₹{result.netPayable.toLocaleString("en-IN")}
                              </span>
                              {hasLop && (
                                <div className="text-[10px] text-destructive font-medium">
                                  −₹{(result.fullMonthly.netPayable - result.netPayable).toLocaleString("en-IN")} deducted
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  onClick={() => handleGeneratePayslipNew(record)}
                                  disabled={payslipGenerating === record.id}
                                  className="px-2.5 py-1.5 bg-primary text-primary-foreground rounded-lg text-[11px] font-bold hover:opacity-90 transition-colors disabled:opacity-50 flex items-center gap-1"
                                  title="Generate & Print Payslip"
                                >
                                  <FileText className="w-3 h-3" />
                                  {payslipGenerating === record.id ? "..." : "Generate"}
                                </button>
                                {existingPayslip && (
                                  <span className="text-[10px] text-emerald-600 font-semibold" title={`Generated on ${new Date(existingPayslip.generatedAt || "").toLocaleDateString("en-GB")}`}>
                                    <Check className="w-3.5 h-3.5 inline" />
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

            {payslipShowHistory && (
              <div className="bg-card rounded-2xl shadow-sm border border-border p-6 mt-6">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-sm font-bold text-foreground">
                    Generated Payslips — {formatPayMonth(payslipMonth, payslipYear)}
                  </h4>
                  <button
                    onClick={() => loadPayslipHistory(payslipMonth, payslipYear)}
                    className="text-xs text-primary font-semibold hover:underline"
                  >
                    Refresh
                  </button>
                </div>

                {payslipHistoryLoading ? (
                  <div className="text-center py-8 text-muted-foreground text-sm">Loading...</div>
                ) : payslipHistory.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground text-sm">
                    No payslips generated for {formatPayMonth(payslipMonth, payslipYear)} yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border text-muted-foreground">
                          <th className="px-3 py-2 text-left font-bold">EMPNO</th>
                          <th className="px-3 py-2 text-left font-bold">Name</th>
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
                          <tr key={p.id} className="hover:bg-muted/50">
                            <td className="px-3 py-2 font-bold text-primary">{p.empNo}</td>
                            <td className="px-3 py-2 font-semibold text-foreground">{p.employeeName}</td>
                            <td className="px-3 py-2 text-center">
                              {p.lopDays > 0 ? (
                                <span className="text-destructive font-bold">{p.lopDays}</span>
                              ) : (
                                <span className="text-muted-foreground">0</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold">₹{Math.round(p.grossEarnings).toLocaleString("en-IN")}</td>
                            <td className="px-3 py-2 text-right font-semibold text-destructive">₹{Math.round(p.totalDeductions).toLocaleString("en-IN")}</td>
                            <td className="px-3 py-2 text-right font-bold text-emerald-600">₹{Math.round(p.netPayable).toLocaleString("en-IN")}</td>
                            <td className="px-3 py-2 text-center text-muted-foreground">
                              {p.generatedAt ? new Date(p.generatedAt).toLocaleDateString("en-GB") : "—"}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <button
                                onClick={() => handleViewSavedPayslip(p)}
                                className="px-2 py-1 bg-primary/10 text-primary rounded text-[10px] font-bold hover:bg-primary/20 transition-colors"
                              >
                                <Eye className="w-3 h-3 inline mr-0.5" /> View
                              </button>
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
        </TabsContent>

        <TabsContent value="manual" className="space-y-6 mt-0">
          <div className="bg-card rounded-2xl shadow-sm border border-border p-6 space-y-6">
            <div className="border-b border-border pb-4">
              <h3 className="text-lg font-bold text-foreground">Manual Pay Slip Generation</h3>
              <p className="text-xs text-muted-foreground">Enter custom salary details to generate and save a payslip manually.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-muted/50 p-4 rounded-xl border border-border space-y-4">
                <span className="text-xs font-extrabold text-primary uppercase tracking-wider block">1. Employee Summary</span>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Employee Code</label>
                    <input type="text" value={payslipEmployeeCode} onChange={(e) => setPayslipEmployeeCode(e.target.value)} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Employee Name</label>
                    <input type="text" value={payslipEmployeeName} onChange={(e) => setPayslipEmployeeName(e.target.value)} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Designation</label>
                    <input type="text" value={payslipDesignation} onChange={(e) => setPayslipDesignation(e.target.value)} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Department</label>
                    <input type="text" value={payslipDepartment} onChange={(e) => setPayslipDepartment(e.target.value)} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-muted-foreground font-semibold mb-1">Working Days</label>
                      <input type="number" value={payslipWorkingDays} onChange={(e) => setPayslipWorkingDays(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                    </div>
                    <div>
                      <label className="block text-muted-foreground font-semibold mb-1">LOP Days</label>
                      <input type="number" value={payslipLopDays} onChange={(e) => setPayslipLopDays(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-muted-foreground font-semibold mb-1">Pay Month</label>
                      <select value={manualMonth} onChange={(e) => setManualMonth(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2">
                        {MONTH_NAMES.map((m, i) => (
                          <option key={m} value={i + 1}>{m}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-muted-foreground font-semibold mb-1">Pay Year</label>
                      <input type="number" value={manualYear} onChange={(e) => setManualYear(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Annual CTC</label>
                    <input type="number" value={payslipAnnualCtc} onChange={(e) => setPayslipAnnualCtc(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                </div>
              </div>

              <div className="bg-muted/50 p-4 rounded-xl border border-border space-y-4">
                <span className="text-xs font-extrabold text-primary uppercase tracking-wider block">2. Identity & Bank Details</span>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Date of Joining</label>
                    <input type="text" value={payslipDateOfJoining} onChange={(e) => setPayslipDateOfJoining(e.target.value)} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Bank Name</label>
                    <input type="text" value={payslipBankName} onChange={(e) => setPayslipBankName(e.target.value)} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Bank Account Number</label>
                    <input type="text" value={payslipBankAccount} onChange={(e) => setPayslipBankAccount(e.target.value)} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">UAN</label>
                    <input type="text" value={payslipUan} onChange={(e) => setPayslipUan(e.target.value)} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">PAN</label>
                    <input type="text" value={payslipPan} onChange={(e) => setPayslipPan(e.target.value)} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                </div>
              </div>

              <div className="bg-muted/50 p-4 rounded-xl border border-border space-y-4">
                <span className="text-xs font-extrabold text-primary uppercase tracking-wider block">3. Earnings & YTD Figures</span>
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-muted-foreground font-semibold mb-1">Basic Monthly</label>
                      <input type="number" value={payslipBasic} onChange={(e) => handlePayslipBasicChange(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2 font-bold" />
                    </div>
                    <div>
                      <label className="block text-muted-foreground font-semibold mb-1">Basic YTD</label>
                      <input type="number" value={payslipBasicYtd} onChange={(e) => setPayslipBasicYtd(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-muted-foreground font-semibold mb-1">HRA Monthly</label>
                      <input type="number" value={payslipHra} onChange={(e) => setPayslipHra(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                    </div>
                    <div>
                      <label className="block text-muted-foreground font-semibold mb-1">HRA YTD</label>
                      <input type="number" value={payslipHraYtd} onChange={(e) => setPayslipHraYtd(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-muted-foreground font-semibold mb-1">Bonus Monthly</label>
                      <input type="number" value={payslipBonus} onChange={(e) => setPayslipBonus(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                    </div>
                    <div>
                      <label className="block text-muted-foreground font-semibold mb-1">Bonus YTD</label>
                      <input type="number" value={payslipBonusYtd} onChange={(e) => setPayslipBonusYtd(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-muted-foreground font-semibold mb-1">Flexi Monthly</label>
                      <input type="number" value={payslipFlexi} onChange={(e) => setPayslipFlexi(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                    </div>
                    <div>
                      <label className="block text-muted-foreground font-semibold mb-1">Flexi YTD</label>
                      <input type="number" value={payslipFlexiYtd} onChange={(e) => setPayslipFlexiYtd(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-muted-foreground font-semibold mb-1">Medical Monthly</label>
                      <input type="number" value={payslipMedical} onChange={(e) => setPayslipMedical(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                    </div>
                    <div>
                      <label className="block text-muted-foreground font-semibold mb-1">Medical YTD</label>
                      <input type="number" value={payslipMedicalYtd} onChange={(e) => setPayslipMedicalYtd(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-muted/50 p-4 rounded-xl border border-border space-y-4">
                <span className="text-xs font-extrabold text-primary uppercase tracking-wider block">4. Deductions</span>
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Employee ESI</label>
                    <input type="number" value={payslipEsi} onChange={(e) => setPayslipEsi(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Employee ESI YTD</label>
                    <input type="number" value={payslipEsiYtd} onChange={(e) => setPayslipEsiYtd(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">PT Monthly</label>
                    <input type="number" value={payslipPt} onChange={(e) => setPayslipPt(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">PT YTD</label>
                    <input type="number" value={payslipPtYtd} onChange={(e) => setPayslipPtYtd(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Employee EPF</label>
                    <input type="number" value={payslipEpf} onChange={(e) => setPayslipEpf(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Employee EPF YTD</label>
                    <input type="number" value={payslipEpfYtd} onChange={(e) => setPayslipEpfYtd(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Gratuity Monthly</label>
                    <input type="number" value={payslipGratuity} onChange={(e) => setPayslipGratuity(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Gratuity YTD</label>
                    <input type="number" value={payslipGratuityYtd} onChange={(e) => setPayslipGratuityYtd(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">TDS</label>
                    <input type="number" value={payslipTds} onChange={(e) => setPayslipTds(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                </div>
              </div>

              <div className="bg-muted/50 p-4 rounded-xl border border-border space-y-4">
                <span className="text-xs font-extrabold text-primary uppercase tracking-wider block">5. Employer Contributions</span>
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Employer EPF</label>
                    <input type="number" value={payslipEmployerEpf} onChange={(e) => setPayslipEmployerEpf(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Employer EPF YTD</label>
                    <input type="number" value={payslipEmployerEpfYtd} onChange={(e) => setPayslipEmployerEpfYtd(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Employer ESI</label>
                    <input type="number" value={payslipEmployerEsi} onChange={(e) => setPayslipEmployerEsi(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-muted-foreground font-semibold mb-1">Employer ESI YTD</label>
                    <input type="number" value={payslipEmployerEsiYtd} onChange={(e) => setPayslipEmployerEsiYtd(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
                  </div>
                </div>
              </div>
            </div>

            {saveError && (
              <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3">{saveError}</div>
            )}
            {saveSuccess && (
              <div className="text-sm text-green-700 dark:text-green-400 bg-green-100/60 dark:bg-green-950/40 border border-green-200 dark:border-green-900 rounded-lg px-4 py-3">{saveSuccess}</div>
            )}

            <div className="flex justify-end gap-3 pt-4 border-t border-border">
              <button
                disabled={saving}
                onClick={async () => {
                  if (!payslipEmployeeCode.trim() || !payslipEmployeeName.trim()) {
                    setSaveError("Employee Code and Employee Name are required.");
                    return;
                  }
                  setSaving(true);
                  setSaveError(null);
                  setSaveSuccess(null);

                  const grossEarnings = payslipBasic + payslipHra + payslipBonus + payslipFlexi + payslipMedical;
                  const totalDeductions = payslipEsi + payslipPt + payslipEpf + payslipTds;
                  const netPayable = grossEarnings - totalDeductions;

                  try {
                    await payslipApi.generate({
                      empNo: payslipEmployeeCode.trim(),
                      employeeName: payslipEmployeeName.trim(),
                      designation: payslipDesignation || null,
                      department: payslipDepartment || null,
                      payMonth: manualMonth,
                      payYear: manualYear,
                      totalDays: payslipWorkingDays,
                      lopDays: payslipLopDays,
                      paidDays: payslipWorkingDays - payslipLopDays,
                      annualCtc: payslipAnnualCtc,
                      basicSalary: payslipBasic,
                      hra: payslipHra,
                      conveyance: 0,
                      medicalAllowance: payslipMedical,
                      flexiAllowance: payslipFlexi + payslipBonus,
                      grossEarnings,
                      epf: payslipEpf,
                      pt: payslipPt,
                      esi: payslipEsi,
                      tds: payslipTds,
                      totalDeductions,
                      employerEpf: payslipEmployerEpf,
                      employerEsi: payslipEmployerEsi,
                      netPayable,
                    });
                    setSaveSuccess(`Saved to ${payslipEmployeeName}'s payslip history for ${formatPayMonth(manualMonth, manualYear)}.`);

                    const data = {
                      employeeCode: payslipEmployeeCode,
                      employeeName: payslipEmployeeName,
                      dateOfJoining: payslipDateOfJoining,
                      designation: payslipDesignation,
                      workingDays: Number(payslipWorkingDays) || 26,
                      lopDays: Number(payslipLopDays) || 0,
                      bankName: payslipBankName,
                      bankAccount: payslipBankAccount,
                      uan: payslipUan,
                      pan: payslipPan,
                      payMonth: formatPayMonth(manualMonth, manualYear),
                      earnings: [
                        { name: "Basic", amount: Number(payslipBasic), ytd: Number(payslipBasicYtd) },
                        { name: "House Rent Allowance", amount: Number(payslipHra), ytd: Number(payslipHraYtd) },
                        { name: "Statutory Bonus", amount: Number(payslipBonus), ytd: Number(payslipBonusYtd) },
                        { name: "Flexi Allowance", amount: Number(payslipFlexi), ytd: Number(payslipFlexiYtd) },
                        { name: "Medical Allowance", amount: Number(payslipMedical), ytd: Number(payslipMedicalYtd) },
                      ],
                      deductions: [
                        { name: "Employee ESI", amount: Number(payslipEsi), ytd: Number(payslipEsiYtd) },
                        { name: "PT", amount: Number(payslipPt), ytd: Number(payslipPtYtd) },
                        { name: "Employee EPF", amount: Number(payslipEpf), ytd: Number(payslipEpfYtd) },
                        { name: "Gratuity", amount: Number(payslipGratuity), ytd: Number(payslipGratuityYtd) },
                      ],
                      employerContributes: [
                        { name: "Employer EPF", amount: Number(payslipEmployerEpf), ytd: Number(payslipEmployerEpfYtd) },
                        { name: "Employer ESI", amount: Number(payslipEmployerEsi), ytd: Number(payslipEmployerEsiYtd) },
                      ]
                    };
                    openPrintableWindow(buildPayslipHtml(data));
                  } catch (e: any) {
                    setSaveError(e?.message ?? "Failed to save payslip.");
                  } finally {
                    setSaving(false);
                  }
                }}
                className="px-6 py-2.5 bg-primary hover:opacity-90 text-primary-foreground text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? <FileText className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                {saving ? "Saving…" : "Save & Print Pay Slip"}
              </button>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </PageContainer>
  );
}

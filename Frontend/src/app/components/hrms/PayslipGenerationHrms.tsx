import { useEffect, useMemo, useState } from "react";
import { Check, Coins, DollarSign, Eye, FileText } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { notify } from "../ui/notify";
import {
  generateBulkPayslips,
  generatePayslip,
  getEmployeesPaged,
  getPayslipsByMonth,
  PayslipData,
} from "../../services/adminApi";
import { buildPayslipHtml } from "../../utils/hrDocumentBuilders";
import {
  calculatePayslip,
  formatPayMonth,
  getDefaultWorkingDays,
} from "../../utils/payslipCalculator";

interface PayrollEmployee {
  empNo: string;
  name: string;
  designation?: string | null;
  department?: string | null;
  ctcPA?: string | number | null;
  dateOfJoining?: string | null;
  bankName?: string | null;
  accountNumber?: string | null;
  uanNo?: string | null;
  panNo?: string | null;
}

const openPrintableWindow = (html: string) => {
  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  return true;
};

const toPayrollEmployee = (employee: any): PayrollEmployee => ({
  empNo: employee.EMPNO,
  name: employee.name || "Employee",
  designation: employee.designation,
  department: employee.department,
  ctcPA: employee.ctcPA || employee.formData?.ctcPA || employee.formData?.annualCTC || "",
  dateOfJoining: employee.dateOfJoining,
  bankName: employee.bankName,
  accountNumber: employee.accountNumber,
  uanNo: employee.uanNo,
  panNo: employee.panNo,
});

export default function PayslipGenerationHrms() {
  const now = new Date();
  const [employees, setEmployees] = useState<PayrollEmployee[]>([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [payslipMonth, setPayslipMonth] = useState(now.getMonth() + 1);
  const [payslipYear, setPayslipYear] = useState(now.getFullYear());
  const [payslipTotalDays, setPayslipTotalDays] = useState(getDefaultWorkingDays());
  const [payslipLopMap, setPayslipLopMap] = useState<Record<string, number>>({});
  const [payslipHistory, setPayslipHistory] = useState<PayslipData[]>([]);
  const [payslipHistoryLoading, setPayslipHistoryLoading] = useState(false);
  const [payslipGenerating, setPayslipGenerating] = useState<string | null>(null);
  const [payslipShowHistory, setPayslipShowHistory] = useState(false);

  const loadEmployees = async () => {
    setEmployeesLoading(true);
    try {
      const firstPage: any = await getEmployeesPaged({ limit: 100, offset: 0 });
      if (!firstPage?.success) throw new Error(firstPage?.message || "Failed to load employees.");

      const total = Number(firstPage.total || firstPage.data?.length || 0);
      const offsets = Array.from(
        { length: Math.max(0, Math.ceil(total / 100) - 1) },
        (_, index) => (index + 1) * 100,
      );
      const remainingPages: any[] = await Promise.all(
        offsets.map((offset) => getEmployeesPaged({ limit: 100, offset })),
      );
      const records = [firstPage, ...remainingPages]
        .filter((page) => page?.success)
        .flatMap((page) => page.data || []);
      setEmployees(records.map(toPayrollEmployee));
    } catch (error: any) {
      console.error("Failed to load employees for payroll:", error);
      notify.error(error?.message || "Failed to load employees for payroll.");
      setEmployees([]);
    } finally {
      setEmployeesLoading(false);
    }
  };

  const loadPayslipHistory = async (month: number, year: number) => {
    setPayslipHistoryLoading(true);
    try {
      const res = await getPayslipsByMonth(month, year);
      if (res.success) {
        setPayslipHistory(res.data);
        const lopMap: Record<string, number> = {};
        res.data.forEach((payslip) => {
          lopMap[payslip.empNo] = payslip.lopDays;
        });
        setPayslipLopMap((previous) => ({ ...previous, ...lopMap }));
      }
    } catch (error) {
      console.error("Failed to load payslip history:", error);
      notify.error("Failed to load payslip history.");
    } finally {
      setPayslipHistoryLoading(false);
    }
  };

  useEffect(() => {
    void loadEmployees();
  }, []);

  const eligibleEmployees = useMemo(
    () => employees.filter((employee) => Number(employee.ctcPA || 0) > 0),
    [employees],
  );

  const createResult = (employee: PayrollEmployee) =>
    calculatePayslip(
      Number(employee.ctcPA || 0),
      payslipTotalDays,
      payslipLopMap[employee.empNo] || 0,
      {
        empNo: employee.empNo,
        employeeName: employee.name,
        designation: employee.designation || "N/A",
        department: employee.department || "N/A",
      },
      payslipMonth,
      payslipYear,
    );

  const buildPrintablePayslip = (employee: PayrollEmployee, result: ReturnType<typeof calculatePayslip>) => ({
    employeeCode: result.empNo,
    employeeName: result.employeeName,
    dateOfJoining: employee.dateOfJoining ? new Date(employee.dateOfJoining).toLocaleDateString("en-GB") : "—",
    designation: result.designation,
    workingDays: result.totalDays,
    lopDays: result.lopDays,
    bankName: employee.bankName || "—",
    bankAccount: employee.accountNumber || "—",
    uan: employee.uanNo || "—",
    pan: employee.panNo || "—",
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
  });

  const handleGeneratePayslip = async (employee: PayrollEmployee) => {
    const result = createResult(employee);
    openPrintableWindow(buildPayslipHtml(buildPrintablePayslip(employee, result)));

    setPayslipGenerating(employee.empNo);
    try {
      await generatePayslip(result);
      notify.success(`Payslip generated for ${result.employeeName} — ${formatPayMonth(payslipMonth, payslipYear)}.`);
      await loadPayslipHistory(payslipMonth, payslipYear);
    } catch (error: any) {
      console.error("Failed to save payslip:", error);
      notify.error(error?.message || "Payslip printed but failed to save to the database.");
    } finally {
      setPayslipGenerating(null);
    }
  };

  const handleBulkGeneratePayslips = async () => {
    if (eligibleEmployees.length === 0) {
      notify.error("No employees with CTC set. Add annual CTC in Master Employee Data first.");
      return;
    }

    setPayslipGenerating("bulk");
    try {
      const res = await generateBulkPayslips(eligibleEmployees.map(createResult));
      notify.success(
        `Generated ${res.generated} payslips for ${formatPayMonth(payslipMonth, payslipYear)}${res.failed ? ` (${res.failed} failed)` : ""}.`,
      );
      await loadPayslipHistory(payslipMonth, payslipYear);
    } catch (error: any) {
      console.error("Bulk payslip generation failed:", error);
      notify.error(error?.message || "Failed to generate payslips.");
    } finally {
      setPayslipGenerating(null);
    }
  };

  const handleViewSavedPayslip = (payslip: PayslipData) => {
    openPrintableWindow(buildPayslipHtml({
      employeeCode: payslip.empNo,
      employeeName: payslip.employeeName,
      dateOfJoining: "—",
      designation: payslip.designation || "N/A",
      workingDays: payslip.totalDays,
      lopDays: payslip.lopDays,
      bankName: "—",
      bankAccount: "—",
      uan: "—",
      pan: "—",
      payMonth: formatPayMonth(payslip.payMonth, payslip.payYear),
      earnings: [
        { name: "Basic Salary", amount: payslip.basicSalary, ytd: 0 },
        { name: "House Rent Allowance (HRA)", amount: payslip.hra, ytd: 0 },
        { name: "Conveyance Allowance", amount: payslip.conveyance, ytd: 0 },
        { name: "Medical Allowance", amount: payslip.medicalAllowance, ytd: 0 },
        { name: "Special / Flexi Allowance", amount: payslip.flexiAllowance, ytd: 0 },
      ],
      deductions: [
        { name: "Provident Fund (EPF)", amount: payslip.epf, ytd: 0 },
        { name: "Professional Tax (PT)", amount: payslip.pt, ytd: 0 },
        { name: "ESI Contribution", amount: payslip.esi, ytd: 0 },
        { name: "TDS / Income Tax", amount: payslip.tds, ytd: 0 },
      ],
      employerContributes: [
        { name: "Employer PF Contribution", amount: payslip.employerEpf, ytd: 0 },
        { name: "Employer ESI Contribution", amount: payslip.employerEsi, ytd: 0 },
      ],
    }));
  };

  return (
    <PageContainer title="Payslip Generator">
      <div className="space-y-6">
        <div className="bg-card rounded-2xl shadow-sm border border-border p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
            <div>
              <h2 className="text-lg font-bold text-foreground">Monthly Payslip Generation</h2>
              <p className="text-xs text-muted-foreground">Select a month, enter LOP days, then generate payslips from each employee's annual CTC.</p>
            </div>
            <button
              onClick={() => {
                setPayslipShowHistory((visible) => !visible);
                if (!payslipShowHistory) void loadPayslipHistory(payslipMonth, payslipYear);
              }}
              className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${payslipShowHistory ? "bg-blue-50 text-[#010073] border-[#010073]/30" : "bg-card text-foreground border-border hover:border-primary"}`}
            >
              <Eye className="w-3.5 h-3.5 inline mr-1" /> {payslipShowHistory ? "Hide" : "View"} History
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-4 bg-muted/50 rounded-xl p-4 border border-border">
            <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Month
              <select value={payslipMonth} onChange={(event) => { setPayslipMonth(Number(event.target.value)); setPayslipLopMap({}); }} className="block mt-1 bg-card border border-border rounded-lg px-3 py-2 text-sm font-semibold text-foreground">
                {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{new Date(2026, index, 1).toLocaleString("default", { month: "long" })}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Year
              <select value={payslipYear} onChange={(event) => { setPayslipYear(Number(event.target.value)); setPayslipLopMap({}); }} className="block mt-1 bg-card border border-border rounded-lg px-3 py-2 text-sm font-semibold text-foreground">
                {[2024, 2025, 2026, 2027, 2028].map((year) => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Working Days
              <input type="number" min={1} max={31} value={payslipTotalDays} onChange={(event) => setPayslipTotalDays(Math.max(1, Number(event.target.value)))} className="block mt-1 bg-card border border-border rounded-lg px-3 py-2 text-sm font-semibold text-foreground w-24" />
            </label>
            <div className="flex-grow" />
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground"><strong className="text-primary">{eligibleEmployees.length}</strong> employees with CTC</span>
              <button onClick={handleBulkGeneratePayslips} disabled={payslipGenerating === "bulk" || eligibleEmployees.length === 0} className="px-4 py-2 bg-primary hover:opacity-90 text-primary-foreground text-xs font-bold rounded-lg shadow-md disabled:opacity-50">
                <Coins className="w-4 h-4 inline mr-1" /> {payslipGenerating === "bulk" ? "Generating…" : "Generate All Payslips"}
              </button>
            </div>
          </div>
        </div>

        <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr className="bg-muted border-b border-border">
                {['EMPNO', 'Employee Name', 'Designation', 'Annual CTC', 'Monthly Gross', 'LOP Days', 'Paid Days', 'Net Payable', 'Actions'].map((heading) => <th key={heading} className="px-4 py-3 text-left text-[11px] font-extrabold text-muted-foreground uppercase tracking-wider">{heading}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-border">
                {employeesLoading ? (
                  <tr><td colSpan={9} className="px-4 py-12 text-center text-muted-foreground">Loading employees…</td></tr>
                ) : eligibleEmployees.length === 0 ? (
                  <tr><td colSpan={9} className="px-4 py-12 text-center text-muted-foreground"><DollarSign className="w-8 h-8 mx-auto mb-2 opacity-40" /><p className="font-semibold">No employees with CTC set</p><p className="text-xs mt-1">Add annual CTC in Master Employee Data before generating payslips.</p></td></tr>
                ) : eligibleEmployees.map((employee) => {
                  const result = createResult(employee);
                  const lopDays = payslipLopMap[employee.empNo] || 0;
                  const hasLop = lopDays > 0;
                  const existingPayslip = payslipHistory.find((payslip) => payslip.empNo === employee.empNo);
                  return (
                    <tr key={employee.empNo} className={hasLop ? "bg-red-50/30" : "hover:bg-muted/50"}>
                      <td className="px-4 py-3 text-xs font-bold text-primary">{employee.empNo}</td>
                      <td className="px-4 py-3"><div className="text-sm font-semibold text-foreground">{employee.name}</div><div className="text-[10px] text-muted-foreground">{employee.department || ""}</div></td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{employee.designation || "—"}</td>
                      <td className="px-4 py-3 text-xs text-right font-semibold">₹{Number(employee.ctcPA).toLocaleString("en-IN")}</td>
                      <td className="px-4 py-3 text-xs text-right font-semibold">₹{result.fullMonthly.grossEarnings.toLocaleString("en-IN")}</td>
                      <td className="px-4 py-3 text-center"><input type="number" min={0} max={payslipTotalDays} value={lopDays} onChange={(event) => setPayslipLopMap((previous) => ({ ...previous, [employee.empNo]: Math.max(0, Math.min(payslipTotalDays, Number(event.target.value) || 0)) }))} className={`w-16 text-center text-xs font-bold border rounded-lg px-2 py-1.5 ${hasLop ? "border-red-300 bg-red-50 text-red-700" : "border-border bg-card"}`} /></td>
                      <td className="px-4 py-3 text-center text-xs font-bold">{result.paidDays}/{payslipTotalDays}</td>
                      <td className="px-4 py-3 text-right"><span className={hasLop ? "text-sm font-bold text-orange-600" : "text-sm font-bold text-emerald-700"}>₹{result.netPayable.toLocaleString("en-IN")}</span></td>
                      <td className="px-4 py-3 text-center"><button onClick={() => void handleGeneratePayslip(employee)} disabled={payslipGenerating === employee.empNo} className="px-2.5 py-1.5 bg-primary text-primary-foreground rounded-lg text-[11px] font-bold hover:opacity-90 disabled:opacity-50"><FileText className="w-3 h-3 inline mr-1" />{payslipGenerating === employee.empNo ? "Saving…" : "Generate"}</button>{existingPayslip && <Check className="w-3.5 h-3.5 inline ml-1.5 text-emerald-600" aria-label="Already generated" />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {payslipShowHistory && (
          <div className="bg-card rounded-2xl shadow-sm border border-border p-6">
            <div className="flex items-center justify-between mb-4"><h3 className="text-sm font-bold text-foreground">Generated Payslips — {formatPayMonth(payslipMonth, payslipYear)}</h3><button onClick={() => void loadPayslipHistory(payslipMonth, payslipYear)} className="text-xs text-primary font-semibold hover:underline">Refresh</button></div>
            {payslipHistoryLoading ? <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p> : payslipHistory.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No payslips generated for this period.</p> : (
              <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="border-b border-border text-muted-foreground"><th className="px-3 py-2 text-left">EMPNO</th><th className="px-3 py-2 text-left">Name</th><th className="px-3 py-2 text-center">LOP</th><th className="px-3 py-2 text-right">Gross</th><th className="px-3 py-2 text-right">Deductions</th><th className="px-3 py-2 text-right">Net Payable</th><th className="px-3 py-2 text-center">Action</th></tr></thead><tbody className="divide-y divide-border">{payslipHistory.map((payslip) => <tr key={payslip.id} className="hover:bg-muted/50"><td className="px-3 py-2 font-bold text-primary">{payslip.empNo}</td><td className="px-3 py-2 font-semibold">{payslip.employeeName}</td><td className="px-3 py-2 text-center">{payslip.lopDays}</td><td className="px-3 py-2 text-right">₹{Math.round(payslip.grossEarnings).toLocaleString("en-IN")}</td><td className="px-3 py-2 text-right text-red-600">₹{Math.round(payslip.totalDeductions).toLocaleString("en-IN")}</td><td className="px-3 py-2 text-right font-bold text-emerald-700">₹{Math.round(payslip.netPayable).toLocaleString("en-IN")}</td><td className="px-3 py-2 text-center"><button onClick={() => handleViewSavedPayslip(payslip)} className="px-2 py-1 bg-blue-50 text-primary rounded text-[10px] font-bold hover:bg-blue-100"><Eye className="w-3 h-3 inline mr-0.5" />View</button></td></tr>)}</tbody></table></div>
            )}
          </div>
        )}
      </div>
    </PageContainer>
  );
}

import { useState } from "react";
import { FileText, Save } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { buildPayslipHtml } from "../../utils/hrDocumentBuilders";
import { payslipApi } from "../../services/payslipApi";
import { formatPayMonth } from "../../utils/payslipCalculator";

// Relocated from AdminDashboard.tsx's "Pay Slip Generation" tab. HR-only
// feature, no longer reachable from the Admin Dashboard.

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const openPrintableWindow = (html: string) => {
  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  return true;
};

export default function PayslipGenerationHrms() {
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
  const now = new Date();
  const [payslipMonth, setPayslipMonth] = useState(now.getMonth() + 1);
  const [payslipYear, setPayslipYear] = useState(now.getFullYear());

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

  const handlePayslipBasicChange = (val: number) => {
    setPayslipBasic(val);
    setPayslipHra(Math.round(val * 0.5));
    setPayslipEpf(Math.round(val * 0.12));
    setPayslipEmployerEpf(Math.round(val * 0.12));
    setPayslipGratuity(Math.round(val * 0.0481));
    setPayslipEsi(Math.round(val * 0.0075));
    setPayslipEmployerEsi(Math.round(val * 0.0325));
  };

  return (
    <PageContainer title="Salary & Payroll">
      <div className="bg-card rounded-2xl shadow-sm border border-border p-6 space-y-6">
        <div className="border-b border-border pb-4">
          <h3 className="text-lg font-bold text-foreground">Pay Slip Generation</h3>
          <p className="text-xs text-muted-foreground">Enter salary details, save to the employee's payslip history, and generate a printable PDF.</p>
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
                  <select value={payslipMonth} onChange={(e) => setPayslipMonth(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2">
                    {MONTH_NAMES.map((m, i) => (
                      <option key={m} value={i + 1}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-muted-foreground font-semibold mb-1">Pay Year</label>
                  <input type="number" value={payslipYear} onChange={(e) => setPayslipYear(Number(e.target.value))} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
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
                  payMonth: payslipMonth,
                  payYear: payslipYear,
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
                setSaveSuccess(`Saved to ${payslipEmployeeName}'s payslip history for ${formatPayMonth(payslipMonth, payslipYear)}.`);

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
                  payMonth: formatPayMonth(payslipMonth, payslipYear),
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
    </PageContainer>
  );
}

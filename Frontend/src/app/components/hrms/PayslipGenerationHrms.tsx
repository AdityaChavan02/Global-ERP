import { useState } from "react";
import { FileText } from "lucide-react";
import HrmsShell from "./HrmsShell";
import { buildPayslipHtml } from "../../utils/hrDocumentBuilders";

// Relocated from AdminDashboard.tsx's "Pay Slip Generation" tab — HR-only
// feature, no longer reachable from the Admin Dashboard.

const openPrintableWindow = (html: string) => {
  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  return true;
};

export default function PayslipGenerationHrms() {
  const [payslipEmployeeCode, setPayslipEmployeeCode] = useState("AS2111");
  const [payslipEmployeeName, setPayslipEmployeeName] = useState("ANAND CHOUDHARY");
  const [payslipDateOfJoining, setPayslipDateOfJoining] = useState("01 Aug 2025");
  const [payslipDesignation, setPayslipDesignation] = useState("Office Boy");
  const [payslipWorkingDays, setPayslipWorkingDays] = useState(30);
  const [payslipLopDays, setPayslipLopDays] = useState(0);
  const [payslipBankName, setPayslipBankName] = useState("ABHYUDAYA BANK");
  const [payslipBankAccount, setPayslipBankAccount] = useState("22011100041538");
  const [payslipUan, setPayslipUan] = useState("102246008937");
  const [payslipPan, setPayslipPan] = useState("FPWPA0122P");
  const [payslipPayMonth, setPayslipPayMonth] = useState("June 2026");

  const [payslipBasic, setPayslipBasic] = useState(10666);
  const [payslipBasicYtd, setPayslipBasicYtd] = useState(27410);
  const [payslipHra, setPayslipHra] = useState(5333);
  const [payslipHraYtd, setPayslipHraYtd] = useState(13705);
  const [payslipBonus, setPayslipBonus] = useState(888);
  const [payslipBonusYtd, setPayslipBonusYtd] = useState(2282);
  const [payslipFlexi, setPayslipFlexi] = useState(787);
  const [payslipFlexiYtd, setPayslipFlexiYtd] = useState(7684);
  const [payslipMedical, setPayslipMedical] = useState(1250);
  const [payslipMedicalYtd, setPayslipMedicalYtd] = useState(2500);

  const [payslipEsi, setPayslipEsi] = useState(80);
  const [payslipEsiYtd, setPayslipEsiYtd] = useState(294);
  const [payslipPt, setPayslipPt] = useState(200);
  const [payslipPtYtd, setPayslipPtYtd] = useState(600);
  const [payslipEpf, setPayslipEpf] = useState(1280);
  const [payslipEpfYtd, setPayslipEpfYtd] = useState(4360);
  const [payslipGratuity, setPayslipGratuity] = useState(513);
  const [payslipGratuityYtd, setPayslipGratuityYtd] = useState(1026);

  const [payslipEmployerEpf, setPayslipEmployerEpf] = useState(1280);
  const [payslipEmployerEpfYtd, setPayslipEmployerEpfYtd] = useState(4360);
  const [payslipEmployerEsi, setPayslipEmployerEsi] = useState(347);
  const [payslipEmployerEsiYtd, setPayslipEmployerEsiYtd] = useState(1274);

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
    <HrmsShell title="Salary & Payroll">
      <div className="bg-card rounded-2xl shadow-sm border border-border p-6 space-y-6">
        <div className="border-b border-border pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-foreground">Pay Slip Generation</h3>
            <p className="text-xs text-muted-foreground">Configure salary details and generate printable PDF slips for employees.</p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground font-medium">Quick Fill:</span>
            <select
              onChange={(e) => {
                const val = e.target.value;
                if (val === "anand") {
                  setPayslipEmployeeCode("AS2111");
                  setPayslipEmployeeName("ANAND CHOUDHARY");
                  setPayslipDateOfJoining("01 Aug 2025");
                  setPayslipDesignation("Office Boy");
                  setPayslipWorkingDays(30);
                  setPayslipLopDays(0);
                  setPayslipBankName("ABHYUDAYA BANK");
                  setPayslipBankAccount("22011100041538");
                  setPayslipUan("102246008937");
                  setPayslipPan("FPWPA0122P");
                  setPayslipPayMonth("June 2026");
                  handlePayslipBasicChange(10666);
                  setPayslipBasicYtd(27410);
                  setPayslipHraYtd(13705);
                  setPayslipBonus(888);
                  setPayslipBonusYtd(2282);
                  setPayslipFlexi(787);
                  setPayslipFlexiYtd(7684);
                  setPayslipMedical(1250);
                  setPayslipMedicalYtd(2500);
                  setPayslipEsiYtd(294);
                  setPayslipPtYtd(600);
                  setPayslipEpfYtd(4360);
                  setPayslipGratuityYtd(1026);
                  setPayslipEmployerEpfYtd(4360);
                  setPayslipEmployerEsiYtd(1274);
                }
              }}
              className="bg-muted border border-border rounded-lg text-xs font-semibold px-3 py-1.5 focus:outline-none"
            >
              <option value="">Select Employee...</option>
              <option value="anand">Anand Choudhary (Office Boy)</option>
            </select>
          </div>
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
              <div>
                <label className="block text-muted-foreground font-semibold mb-1">Pay Month</label>
                <input type="text" value={payslipPayMonth} onChange={(e) => setPayslipPayMonth(e.target.value)} className="w-full bg-card border border-border rounded-lg px-3 py-2" />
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

        <div className="flex justify-end gap-3 pt-4 border-t border-border">
          <button
            onClick={() => {
              const data = {
                employeeCode: payslipEmployeeCode,
                employeeName: payslipEmployeeName,
                dateOfJoining: payslipDateOfJoining,
                designation: payslipDesignation,
                workingDays: Number(payslipWorkingDays) || 30,
                lopDays: Number(payslipLopDays) || 0,
                bankName: payslipBankName,
                bankAccount: payslipBankAccount,
                uan: payslipUan,
                pan: payslipPan,
                payMonth: payslipPayMonth,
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
            }}
            className="px-6 py-2.5 bg-primary hover:opacity-90 text-primary-foreground text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            Generate &amp; Print Pay Slip
          </button>
        </div>
      </div>
    </HrmsShell>
  );
}

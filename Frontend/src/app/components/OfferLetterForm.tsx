import { useState } from "react";
import { X, Briefcase, UserCheck } from "lucide-react";
import { calculateCTCBreakdown } from "../utils/ctcCalculator";

interface OfferLetterFormProps {
  onClose: () => void;
  onSubmit: (data: any) => void;
}

export default function OfferLetterForm({ onClose, onSubmit }: OfferLetterFormProps) {
  const [employmentType, setEmploymentType] = useState<"fulltime" | "consultant">("fulltime");
  const [formData, setFormData] = useState({
    name: "",
    positionTitle: "",
    currentDate: new Date().toISOString().split("T")[0],
    doj: "",
    location: "",
    designation: "",
    department: "",
    signByDate: "",
    reportingPerson: "",
    salaryType: "CTC",
    ctcPA: "",
    tdsOverridePA: "",
    monthlyGrossFee: "",
  });

  const set = (key: string, val: string) => setFormData(prev => ({ ...prev, [key]: val }));
  const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

  const calcFullTime = () => {
    const ctc = parseFloat(formData.ctcPA) || 0;
    const tdsOverride = formData.tdsOverridePA.trim()
      ? parseFloat(formData.tdsOverridePA)
      : null;
    const breakdown = calculateCTCBreakdown(ctc, { tdsOverride });

    return {
      ctc,
      basicSalary: breakdown.basicSalary,
      basicPlusDa: breakdown.basicPlusDa,
      da: breakdown.da,
      hra: breakdown.hra,
      conveyance: breakdown.conveyance,
      conveyanceAllowance: breakdown.conveyanceAllowance,
      medicalAllowance: breakdown.medicalAllowance,
      statutoryBonus: 0,
      flexiAllowance: breakdown.flexiAllowance,
      grossSalary: breakdown.grossSalary,
      pfEmployee: breakdown.pf,
      pfEmployer: breakdown.pfEmployer,
      esicEmployee: breakdown.esi,
      esicEmployer: breakdown.esiEmployer,
      gratuity: breakdown.gratuity,
      reimbursement: breakdown.reimbursement,
      variable: breakdown.variable,
      pt: breakdown.pt,
      tds: breakdown.tds,
      tdsOverridePA: formData.tdsOverridePA,
      statutoryBenefitsTotal: breakdown.totalEmployerContribution,
      totalEmployerContribution: breakdown.totalEmployerContribution,
      totalBenefits: breakdown.totalBenefits,
      totalCTC: breakdown.totalCTC,
      netHomeSalary: breakdown.netSalary,
      monthlyBreakdown: breakdown.monthlyBreakdown,
    };
  };

  const calcConsultant = () => {
    const monthlyGrossFee = parseFloat(formData.monthlyGrossFee) || 0;
    const tds = monthlyGrossFee * 0.1;
    const netMonthlyFee = monthlyGrossFee - tds;
    return { monthlyGrossFee, tds, netMonthlyFee };
  };

  const ftSalary = calcFullTime();
  const conSalary = calcConsultant();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (employmentType === "fulltime") {
      onSubmit({ ...formData, employmentType: "fulltime", ...calcFullTime() });
    } else {
      onSubmit({ ...formData, employmentType: "consultant", ...calcConsultant() });
    }
  };

  const employeeFields = [
    { label: "Full Name *", key: "name", ph: "Enter full name", type: "text" },
    { label: "Position Title *", key: "positionTitle", ph: "e.g. Senior Engineer", type: "text" },
    { label: "Designation *", key: "designation", ph: "Enter designation", type: "text" },
    { label: "Department *", key: "department", ph: "e.g. Engineering", type: "text" },
    { label: "Location *", key: "location", ph: "e.g. Mumbai Office", type: "text" },
    { label: "Reporting Person *", key: "reportingPerson", ph: "Reporting manager name", type: "text" },
    { label: "Current Date *", key: "currentDate", ph: "", type: "date" },
    { label: "Date of Joining *", key: "doj", ph: "", type: "date" },
    { label: "Sign By Date *", key: "signByDate", ph: "", type: "date" },
  ];

  const autoComponents = [
    { label: "BASIC + DA", annual: ftSalary.basicPlusDa, monthly: ftSalary.basicPlusDa / 12 },
    { label: "HRA", annual: ftSalary.hra, monthly: ftSalary.hra / 12 },
    { label: "Conveyance", annual: ftSalary.conveyance, monthly: ftSalary.conveyance / 12 },
    { label: "Medical Allowance", annual: ftSalary.medicalAllowance, monthly: ftSalary.medicalAllowance / 12 },
    { label: "Flexi Allowance", annual: ftSalary.flexiAllowance, monthly: ftSalary.flexiAllowance / 12 },
    { label: "Gross Salary", annual: ftSalary.grossSalary, monthly: ftSalary.grossSalary / 12 },
    { label: "PT", annual: ftSalary.pt, monthly: ftSalary.pt / 12 },
    { label: "PF", annual: ftSalary.pfEmployee, monthly: ftSalary.pfEmployee / 12 },
    { label: "ESI", annual: ftSalary.esicEmployee, monthly: ftSalary.esicEmployee / 12 },
    { label: "TDS", annual: ftSalary.tds, monthly: ftSalary.tds / 12 },
    { label: "Net Salary", annual: ftSalary.netHomeSalary, monthly: ftSalary.netHomeSalary / 12 },
    { label: "Employer PF", annual: ftSalary.pfEmployer, monthly: ftSalary.pfEmployer / 12 },
    { label: "Employer ESI", annual: ftSalary.esicEmployer, monthly: ftSalary.esicEmployer / 12 },
    { label: "Gratuity", annual: ftSalary.gratuity, monthly: ftSalary.gratuity / 12 },
    { label: "Reimbursement", annual: ftSalary.reimbursement, monthly: ftSalary.reimbursement / 12 },
    { label: "Variable", annual: ftSalary.variable, monthly: ftSalary.variable / 12 },
    { label: "Total CTC", annual: ftSalary.totalCTC, monthly: ftSalary.totalCTC / 12 },
  ];

  return (
    <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl my-8" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 rounded-t-2xl" style={{ backgroundColor: "#010073" }}>
          <h2 className="text-xl font-semibold text-white">Offer Letter Template</h2>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/10 text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[calc(100vh-200px)] overflow-y-auto">
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setEmploymentType("fulltime")}
              className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border-2 font-medium text-sm transition-all ${
                employmentType === "fulltime"
                  ? "border-[#010073] bg-[#010073] text-white shadow-md"
                  : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
              }`}
            >
              <Briefcase className="w-4 h-4" />
              Full Time (CTC Basis)
            </button>
            <button
              type="button"
              onClick={() => setEmploymentType("consultant")}
              className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border-2 font-medium text-sm transition-all ${
                employmentType === "consultant"
                  ? "border-[#010073] bg-[#010073] text-white shadow-md"
                  : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
              }`}
            >
              <UserCheck className="w-4 h-4" />
              Consultant (Monthly Basis)
            </button>
          </div>

          <div className="bg-gray-50 border border-gray-200 rounded-lg p-5">
            <h3 className="text-sm font-semibold text-[#010073] mb-4">Employee Information</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {employeeFields.map(({ label, key, ph, type }) => (
                <div key={key}>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">{label}</label>
                  <input
                    type={type}
                    required
                    value={(formData as any)[key]}
                    onChange={e => set(key, e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] text-sm"
                    placeholder={ph}
                  />
                </div>
              ))}
            </div>
          </div>

          {employmentType === "fulltime" && (
            <>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-5">
                <h3 className="text-sm font-semibold text-[#010073] mb-4">Salary Structure - Annexure 1 (CTC Basis)</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">CTC Per Annum (Rs.) *</label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={formData.ctcPA}
                      onChange={e => set("ctcPA", e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] text-sm"
                      placeholder="e.g. 910000"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Manual TDS / Declaration Amount (Rs. PA)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.tdsOverridePA}
                      onChange={e => set("tdsOverridePA", e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] text-sm"
                      placeholder="Leave blank for auto TDS"
                    />
                    <p className="text-xs text-gray-500 mt-1">Optional. If entered, this replaces auto TDS.</p>
                  </div>
                  <div className="bg-white rounded-lg p-3 border-2 border-[#0dc74b]">
                    <label className="block text-xs font-medium text-gray-500 mb-1">BASIC + DA (50% of CTC)</label>
                    <p className="text-lg font-bold text-[#010073]">Rs. {fmt(ftSalary.basicPlusDa)}</p>
                    <p className="text-xs text-gray-400">PM: Rs. {fmt(ftSalary.basicPlusDa / 12)}</p>
                  </div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                  <table className="w-full text-sm">
                    <tbody className="divide-y">
                      <tr className="bg-gray-100">
                        <td className="px-4 py-2 font-semibold text-gray-800">Components</td>
                        <td className="px-4 py-2 font-semibold text-gray-800 text-right">Annual</td>
                        <td className="px-4 py-2 font-semibold text-gray-800 text-right">Monthly</td>
                      </tr>
                      {autoComponents.map(row => (
                        <tr key={row.label} className={row.label === "Gross Salary" || row.label === "Net Salary" || row.label === "Total CTC" ? "bg-yellow-50 font-semibold" : ""}>
                          <td className="px-4 py-2 text-gray-700">{row.label}</td>
                          <td className="px-4 py-2 text-right text-gray-700">Rs. {fmt(row.annual)}</td>
                          <td className="px-4 py-2 text-right text-gray-700">Rs. {fmt(row.monthly)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-lg p-6 text-white" style={{ background: "linear-gradient(135deg, #010073, #0dc74b)" }}>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: "Gross Salary (PM)", val: ftSalary.grossSalary / 12 },
                    { label: "Gross Salary (PA)", val: ftSalary.grossSalary },
                    { label: "Net Salary (PM)", val: ftSalary.netHomeSalary / 12 },
                    { label: "Net Salary (PA)", val: ftSalary.netHomeSalary },
                  ].map(({ label, val }) => (
                    <div key={label}>
                      <p className="text-xs opacity-80 mb-1">{label}</p>
                      <p className="text-xl font-bold">Rs. {fmt(val)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {employmentType === "consultant" && (
            <>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-5">
                <h3 className="text-sm font-semibold text-[#010073] mb-4">Fee Structure - Annexure 1 (Monthly Basis)</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Monthly Gross Fee (Rs.) *</label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={formData.monthlyGrossFee}
                      onChange={e => set("monthlyGrossFee", e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] text-sm"
                      placeholder="e.g. 50000"
                    />
                  </div>

                  <div className="bg-white rounded-lg p-3 border border-gray-300">
                    <label className="block text-xs font-medium text-gray-500 mb-1">TDS Deduction (10%)</label>
                    <p className="text-sm font-semibold text-red-600">- Rs. {fmt(conSalary.tds)}</p>
                  </div>

                  <div className="bg-white rounded-lg p-3 border-2 border-[#0dc74b]">
                    <label className="block text-xs font-medium text-gray-500 mb-1">Net Monthly Fee</label>
                    <p className="text-lg font-bold text-[#010073]">Rs. {fmt(conSalary.netMonthlyFee)}</p>
                  </div>
                </div>
              </div>

              <div className="rounded-lg p-6 text-white" style={{ background: "linear-gradient(135deg, #010073, #0dc74b)" }}>
                <div className="grid grid-cols-3 gap-4">
                  {[
                    { label: "Monthly Gross Fee", val: conSalary.monthlyGrossFee },
                    { label: "TDS (10%)", val: conSalary.tds },
                    { label: "Net Monthly Fee", val: conSalary.netMonthlyFee },
                  ].map(({ label, val }) => (
                    <div key={label}>
                      <p className="text-xs opacity-80 mb-1">{label}</p>
                      <p className="text-xl font-bold">Rs. {fmt(val)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-6 py-3 border-2 border-[#010073] rounded-lg text-sm font-medium text-[#010073] hover:bg-blue-50 transition-colors">
              Cancel
            </button>
            <button type="submit" className="flex-1 px-6 py-3 rounded-lg text-sm font-medium text-white transition-colors hover:opacity-90" style={{ backgroundColor: "#010073" }}>
              Generate Offer Letter
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

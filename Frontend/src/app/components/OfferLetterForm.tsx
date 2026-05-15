import { useState } from "react";
import { X, Briefcase, UserCheck } from "lucide-react";

interface OfferLetterFormProps {
  onClose: () => void;
  onSubmit: (data: any) => void;
}

export default function OfferLetterForm({ onClose, onSubmit }: OfferLetterFormProps) {
  const [employmentType, setEmploymentType] = useState<"fulltime" | "consultant">("fulltime");

  // ── Shared fields ──────────────────────────────────────────────────────────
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

    // Full-time fields
    salaryType: "CTC",
    ctcPA: "",
    daPercent: "",
    hraPercent: "",
    conveyanceAllowance: "",
    statutoryBonus: "",
    flexiAllowance: "",

    // Consultant fields
    monthlyGrossFee: "",
  });

  // ── Salary calculators ─────────────────────────────────────────────────────

  const calcFullTime = () => {
    const ctc = parseFloat(formData.ctcPA) || 0;
    const basicSalary = ctc * 0.5;
    const da = basicSalary * (parseFloat(formData.daPercent) || 0) / 100;
    const hra = basicSalary * (parseFloat(formData.hraPercent) || 0) / 100;
    const conveyance = parseFloat(formData.conveyanceAllowance) || 0;
    const statutoryBonus = parseFloat(formData.statutoryBonus) || 0;
    const flexiAllowance = parseFloat(formData.flexiAllowance) || 0;
    const grossSalary = basicSalary + da + hra + conveyance + statutoryBonus + flexiAllowance;
    const pfEmployee = basicSalary * 0.12;
    const pfEmployer = basicSalary * 0.12;
    const gratuity = basicSalary * 0.0481;
    const pt = 200;
    const tds = 0;
    const statutoryBenefitsTotal = pfEmployer + gratuity;
    const totalCTC = grossSalary + statutoryBenefitsTotal;
    const netHomeSalary = grossSalary - pfEmployee - pt - tds;
    return { ctc, basicSalary, da, hra, conveyance, statutoryBonus, flexiAllowance, grossSalary, pfEmployee, pfEmployer, esicEmployee: 0, esicEmployer: 0, gratuity, pt, tds, statutoryBenefitsTotal, totalCTC, netHomeSalary };
  };

  const calcConsultant = () => {
    const monthlyGrossFee = parseFloat(formData.monthlyGrossFee) || 0;
    const tds = monthlyGrossFee * 0.10;
    const netMonthlyFee = monthlyGrossFee - tds;
    return { monthlyGrossFee, tds, netMonthlyFee };
  };

  const ftSalary = calcFullTime();
  const conSalary = calcConsultant();

  const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (employmentType === "fulltime") {
      onSubmit({ ...formData, employmentType: "fulltime", ...calcFullTime() });
    } else {
      onSubmit({ ...formData, employmentType: "consultant", ...calcConsultant() });
    }
  };

  const set = (key: string, val: string) => setFormData(prev => ({ ...prev, [key]: val }));

  // ── Common employee info fields ────────────────────────────────────────────
  const employeeFields = [
    { label: "Full Name *",        key: "name",            ph: "Enter full name",        type: "text" },
    { label: "Position Title *",   key: "positionTitle",   ph: "e.g. Senior Engineer",   type: "text" },
    { label: "Designation *",      key: "designation",     ph: "Enter designation",      type: "text" },
    { label: "Department *",       key: "department",      ph: "e.g. Engineering",       type: "text" },
    { label: "Location *",         key: "location",        ph: "e.g. Mumbai Office",     type: "text" },
    { label: "Reporting Person *", key: "reportingPerson", ph: "Reporting manager name", type: "text" },
    { label: "Current Date *",     key: "currentDate",     ph: "",                       type: "date" },
    { label: "Date of Joining *",  key: "doj",             ph: "",                       type: "date" },
    { label: "Sign By Date *",     key: "signByDate",      ph: "",                       type: "date" },
  ];

  return (
    <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl my-8" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 rounded-t-2xl" style={{ backgroundColor: "#010073" }}>
          <h2 className="text-xl font-semibold text-white">Offer Letter Template</h2>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/10 text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[calc(100vh-200px)] overflow-y-auto">

          {/* ── Employment Type Toggle ── */}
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

          {/* ── Employee Information ── */}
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

          {/* ══════ FULL TIME SALARY SECTION ══════ */}
          {employmentType === "fulltime" && (
            <>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-5">
                <h3 className="text-sm font-semibold text-[#010073] mb-4">Salary Structure — Annexure 1 (CTC Basis)</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Salary Type *</label>
                    <select
                      value={formData.salaryType}
                      onChange={e => set("salaryType", e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] text-sm bg-white"
                    >
                      <option value="CTC">CTC</option>
                      <option value="Take Home">Take Home Salary</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">CTC Per Annum (₹) *</label>
                    <input
                      type="number" required min="0" step="0.01"
                      value={formData.ctcPA}
                      onChange={e => set("ctcPA", e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] text-sm"
                      placeholder="e.g. 600000"
                    />
                  </div>

                  <div className="bg-white rounded-lg p-3 border-2 border-[#0dc74b]">
                    <label className="block text-xs font-medium text-gray-500 mb-1">Basic Salary (50% of CTC) — PA</label>
                    <p className="text-lg font-bold text-[#010073]">₹ {fmt(ftSalary.basicSalary)}</p>
                    <p className="text-xs text-gray-400">PM: ₹ {fmt(ftSalary.basicSalary / 12)}</p>
                  </div>

                  {[
                    { label: "DA (% of Basic)",            key: "daPercent",          ph: "e.g. 10",   note: `PA: ₹ ${fmt(ftSalary.da)}`  },
                    { label: "HRA (% of Basic)",           key: "hraPercent",         ph: "e.g. 40",   note: `PA: ₹ ${fmt(ftSalary.hra)}` },
                    { label: "Conveyance Allowance (₹ PA)",key: "conveyanceAllowance",ph: "e.g. 19200",note: ""                           },
                    { label: "Statutory Bonus (₹ PA)",     key: "statutoryBonus",     ph: "e.g. 0",    note: ""                           },
                    { label: "Flexi Allowance (₹ PA)",     key: "flexiAllowance",     ph: "e.g. 0",    note: ""                           },
                  ].map(({ label, key, ph, note }) => (
                    <div key={key}>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">{label}</label>
                      <input
                        type="number" min="0" step="0.01"
                        value={(formData as any)[key]}
                        onChange={e => set(key, e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] text-sm"
                        placeholder={ph}
                      />
                      {note && <p className="text-xs text-gray-500 mt-1">{note}</p>}
                    </div>
                  ))}

                  {[
                    { label: "PF Employee (12% Basic)", val: ftSalary.pfEmployee },
                    { label: "PF Employer (12% Basic)", val: ftSalary.pfEmployer },
                    { label: "Gratuity (4.81% Basic)",  val: ftSalary.gratuity   },
                    { label: "Professional Tax (₹ PA)", val: ftSalary.pt         },
                  ].map(({ label, val }) => (
                    <div key={label} className="bg-white rounded-lg p-3 border border-gray-300">
                      <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
                      <p className="text-sm font-semibold text-gray-700">₹ {fmt(val)}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Preview strip */}
              <div className="rounded-lg p-6 text-white" style={{ background: "linear-gradient(135deg, #010073, #0dc74b)" }}>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: "Gross Salary (PM)",    val: ftSalary.grossSalary / 12    },
                    { label: "Gross Salary (PA)",    val: ftSalary.grossSalary         },
                    { label: "Net Take-Home (PM)",   val: ftSalary.netHomeSalary / 12  },
                    { label: "Net Take-Home (PA)",   val: ftSalary.netHomeSalary       },
                  ].map(({ label, val }) => (
                    <div key={label}>
                      <p className="text-xs opacity-80 mb-1">{label}</p>
                      <p className="text-xl font-bold">₹ {fmt(val)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ══════ CONSULTANT SALARY SECTION ══════ */}
          {employmentType === "consultant" && (
            <>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-5">
                <h3 className="text-sm font-semibold text-[#010073] mb-4">Fee Structure — Annexure 1 (Monthly Basis)</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Monthly Gross Fee (₹) *</label>
                    <input
                      type="number" required min="0" step="0.01"
                      value={formData.monthlyGrossFee}
                      onChange={e => set("monthlyGrossFee", e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] text-sm"
                      placeholder="e.g. 50000"
                    />
                  </div>

                  <div className="bg-white rounded-lg p-3 border border-gray-300">
                    <label className="block text-xs font-medium text-gray-500 mb-1">TDS Deduction (10%)</label>
                    <p className="text-sm font-semibold text-red-600">– ₹ {fmt(conSalary.tds)}</p>
                  </div>

                  <div className="bg-white rounded-lg p-3 border-2 border-[#0dc74b]">
                    <label className="block text-xs font-medium text-gray-500 mb-1">Net Monthly Fee</label>
                    <p className="text-lg font-bold text-[#010073]">₹ {fmt(conSalary.netMonthlyFee)}</p>
                  </div>
                </div>
              </div>

              {/* Preview strip */}
              <div className="rounded-lg p-6 text-white" style={{ background: "linear-gradient(135deg, #010073, #0dc74b)" }}>
                <div className="grid grid-cols-3 gap-4">
                  {[
                    { label: "Monthly Gross Fee",  val: conSalary.monthlyGrossFee },
                    { label: "TDS (10%)",          val: conSalary.tds             },
                    { label: "Net Monthly Fee",    val: conSalary.netMonthlyFee   },
                  ].map(({ label, val }) => (
                    <div key={label}>
                      <p className="text-xs opacity-80 mb-1">{label}</p>
                      <p className="text-xl font-bold">₹ {fmt(val)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Actions */}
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
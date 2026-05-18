import { useState } from "react";
import { X, Plus, Trash2 } from "lucide-react";

interface VendorRegistrationFormProps {
  onClose: () => void;
}

const inputCls = "w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] text-sm";
const labelCls = "block text-sm font-medium text-gray-700 mb-1";

const SectionHeader = ({ letter, title }: { letter: string; title: string }) => (
  <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg mb-4" style={{ backgroundColor: "#010073" }}>
    <span className="text-white font-bold text-sm">{letter}</span>
    <span className="text-white font-semibold text-sm tracking-wide uppercase">{title}</span>
  </div>
);

const SubHeader = ({ letter, title }: { letter: string; title: string }) => (
  <div className="flex items-center gap-2 px-3 py-2 rounded-md mb-3" style={{ backgroundColor: "#3d3d9e" }}>
    <span className="text-white font-semibold text-xs">{letter}</span>
    <span className="text-white font-medium text-xs uppercase tracking-wide">{title}</span>
  </div>
);

export default function VendorRegistrationForm({ onClose }: VendorRegistrationFormProps) {
  // ── Section A ──────────────────────────────────────────────────────────────
  const [companyProfile, setCompanyProfile] = useState({
    legalName: "", tradeName: "", orgType: "", yearEstablished: "",
    registeredAddress: "", corporateAddress: "", contactPerson: "",
    designation: "", mobile: "", email: "", website: "",
    pan: "", gstin: "", cin: "", udyam: "", epf: "", esic: "",
  });

  // ── Section B ──────────────────────────────────────────────────────────────
  const [bankDetails, setBankDetails] = useState({
    bankName: "", branch: "", accountName: "", accountNumber: "",
    ifscCode: "", micrCode: "", cancelledCheque: "",
  });

  // ── Section C ──────────────────────────────────────────────────────────────
  const [natureOfBusiness, setNatureOfBusiness] = useState({
    civilContractor: "", subcontractor: "", materialSupplier: "",
    equipment: "", consultant: "", serviceProvider: "", supplier: "",
  });

  // ── Section D — Experience (4 clients) ────────────────────────────────────
  const [experience, setExperience] = useState(
    Array.from({ length: 4 }, () => ({
      projectName: "", clientName: "", location: "",
      workDescription: "", contractValue: "", year: "", completionStatus: "",
    }))
  );

  // ── Section E — Financial (4 FYs) ─────────────────────────────────────────
  const financialYears = ["FY 2025-26", "FY 2024-25", "FY 2023-24", "FY 2022-23"];
  const [financial, setFinancial] = useState(
    Array.from({ length: 4 }, () => ({ turnover: "", netProfit: "", caCertified: "" }))
  );

  // ── Technical — Equipment List (4 items) ──────────────────────────────────
  const [equipmentList, setEquipmentList] = useState(
    Array.from({ length: 4 }, () => ({ name: "", capacity: "", quantity: "", ownedHired: "" }))
  );

  // ── Technical — Key Personnel ─────────────────────────────────────────────
  const [personnel, setPersonnel] = useState([
    { designation: "", qualification: "", experience: "", certification: "" },
  ]);

  // ── Section F — Compliance ────────────────────────────────────────────────
  const complianceItems = [
    "PAN Copy", "GST Certificate", "Incorporation Certificate", "MSME Certificate",
    "Audited Financials", "Work Orders Attached", "ISO Certification",
    "Labour License", "EPF & ESIC Registration",
  ];
  const [compliance, setCompliance] = useState<Record<string, boolean>>(
    Object.fromEntries(complianceItems.map((k) => [k, false]))
  );

  const setCP = (k: string, v: string) => setCompanyProfile(p => ({ ...p, [k]: v }));
  const setBank = (k: string, v: string) => setBankDetails(p => ({ ...p, [k]: v }));
  const setNOB = (k: string, v: string) => setNatureOfBusiness(p => ({ ...p, [k]: v }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Create vendor registration object
    const vendorRegistration = {
      id: Date.now().toString(),
      submittedAt: new Date().toISOString(),
      status: "Pending", // Pending, Approved, Rejected
      rejectionReason: null,
      companyProfile,
      bankDetails,
      natureOfBusiness,
      experience,
      financial,
      equipmentList,
      personnel,
      compliance,
    };

    // Get existing vendor registrations from localStorage
    const existing = localStorage.getItem("vendorRegistrations");
    const registrations = existing ? JSON.parse(existing) : [];

    // Add new registration
    registrations.push(vendorRegistration);
    localStorage.setItem("vendorRegistrations", JSON.stringify(registrations));

    console.log("Vendor Registration Submitted", vendorRegistration);
    alert("Vendor registration submitted successfully! It will be reviewed by the procurement team.");
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-5xl my-8" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 rounded-t-2xl" style={{ backgroundColor: "#010073" }}>
          <div>
            <h2 className="text-xl font-bold text-white">Vendor Registration Form</h2>
            <p className="text-xs text-blue-200 mt-0.5">[Company Name]</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/10 text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-8 max-h-[calc(100vh-160px)] overflow-y-auto">

          {/* ══════ A — COMPANY PROFILE ══════ */}
          <section>
            <SectionHeader letter="A" title="Company Profile" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { label: "Legal Name (as per PAN)", key: "legalName", type: "text" },
                { label: "Trade Name",               key: "tradeName",       type: "text" },
                { label: "Type of Organization",     key: "orgType",         type: "text" },
                { label: "Year of Establishment",    key: "yearEstablished", type: "text" },
                { label: "Contact Person",           key: "contactPerson",   type: "text" },
                { label: "Designation",              key: "designation",     type: "text" },
                { label: "Mobile Number",            key: "mobile",          type: "tel"  },
                { label: "Email ID",                 key: "email",           type: "email"},
                { label: "Website",                  key: "website",         type: "text" },
                { label: "PAN Number",               key: "pan",             type: "text" },
                { label: "GSTIN",                    key: "gstin",           type: "text" },
                { label: "CIN (if applicable)",      key: "cin",             type: "text" },
                { label: "Udyam (MSME) No",          key: "udyam",           type: "text" },
                { label: "EPF Registration No",      key: "epf",             type: "text" },
                { label: "ESIC Registration No",     key: "esic",            type: "text" },
              ].map(({ label, key, type }) => (
                <div key={key}>
                  <label className={labelCls}>{label}</label>
                  <input type={type} value={(companyProfile as any)[key]} onChange={e => setCP(key, e.target.value)} className={inputCls} placeholder={`Enter ${label.toLowerCase()}`} />
                </div>
              ))}
              <div className="md:col-span-2">
                <label className={labelCls}>Registered Address</label>
                <textarea rows={2} value={companyProfile.registeredAddress} onChange={e => setCP("registeredAddress", e.target.value)} className={`${inputCls} resize-none`} placeholder="Enter registered address" />
              </div>
              <div className="md:col-span-2">
                <label className={labelCls}>Corporate Address</label>
                <textarea rows={2} value={companyProfile.corporateAddress} onChange={e => setCP("corporateAddress", e.target.value)} className={`${inputCls} resize-none`} placeholder="Enter corporate address" />
              </div>
            </div>
          </section>

          {/* ══════ B — BANK DETAILS ══════ */}
          <section>
            <SectionHeader letter="B" title="Bank Details" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { label: "Bank Name",    key: "bankName"      },
                { label: "Branch",       key: "branch"        },
                { label: "Account Name", key: "accountName"   },
                { label: "Account Number",key:"accountNumber" },
                { label: "IFSC Code",    key: "ifscCode"      },
                { label: "MICR Code",    key: "micrCode"      },
              ].map(({ label, key }) => (
                <div key={key}>
                  <label className={labelCls}>{label}</label>
                  <input type="text" value={(bankDetails as any)[key]} onChange={e => setBank(key, e.target.value)} className={inputCls} placeholder={`Enter ${label.toLowerCase()}`} />
                </div>
              ))}
              <div>
                <label className={labelCls}>Cancelled Cheque Submitted</label>
                <select value={bankDetails.cancelledCheque} onChange={e => setBank("cancelledCheque", e.target.value)} className={`${inputCls} bg-white`}>
                  <option value="">Select...</option>
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
              </div>
            </div>
          </section>

          {/* ══════ C — NATURE OF BUSINESS ══════ */}
          <section>
            <SectionHeader letter="C" title="Nature of Business" />
            <p className="text-xs text-gray-500 mb-3">Enter applicable details for each business type (leave blank if not applicable)</p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { label: "Civil Contractor",  key: "civilContractor"  },
                { label: "Subcontractor",     key: "subcontractor"    },
                { label: "Material Supplier", key: "materialSupplier" },
                { label: "Equipment",         key: "equipment"        },
                { label: "Consultant",        key: "consultant"       },
                { label: "Service Provider",  key: "serviceProvider"  },
                { label: "Supplier",          key: "supplier"         },
              ].map(({ label, key }) => (
                <div key={key} className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg">
                  <input
                    type="checkbox"
                    id={`nob-${key}`}
                    checked={(natureOfBusiness as any)[key] === "Yes"}
                    onChange={e => setNOB(key, e.target.checked ? "Yes" : "")}
                    className="w-4 h-4 accent-[#010073] flex-shrink-0"
                  />
                  <label htmlFor={`nob-${key}`} className="text-sm font-medium text-gray-700 cursor-pointer">{label}</label>
                </div>
              ))}
            </div>
          </section>

          {/* ══════ D — EXPERIENCE DETAILS ══════ */}
          <section>
            <SectionHeader letter="D" title="Experience Details" />
            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr style={{ backgroundColor: "#010073" }}>
                    <th className="px-3 py-3 text-left text-white font-medium whitespace-nowrap text-xs" style={{ minWidth: "160px" }}>Field</th>
                    {["Client 1", "Client 2", "Client 3", "Client 4"].map(c => (
                      <th key={c} className="px-3 py-3 text-center text-white font-medium whitespace-nowrap text-xs" style={{ minWidth: "160px" }}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    { label: "Project Name",        key: "projectName",       type: "text"     },
                    { label: "Client Name",         key: "clientName",        type: "text"     },
                    { label: "Location",            key: "location",          type: "text"     },
                    { label: "Work Description",    key: "workDescription",   type: "text"     },
                    { label: "Contract Value (INR)",key: "contractValue",     type: "number"   },
                    { label: "Year",                key: "year",              type: "text"     },
                    { label: "Completion Status",   key: "completionStatus",  type: "text"     },
                  ].map(({ label, key, type }, rowIdx) => (
                    <tr key={key} className={rowIdx % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                      <td className="px-3 py-2 font-medium text-gray-700 text-xs border border-gray-200">{label}</td>
                      {experience.map((exp, ci) => (
                        <td key={ci} className="px-2 py-1.5 border border-gray-200">
                          <input
                            type={type}
                            value={(exp as any)[key]}
                            onChange={e => {
                              const updated = [...experience];
                              updated[ci] = { ...updated[ci], [key]: e.target.value };
                              setExperience(updated);
                            }}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#010073]"
                            placeholder="—"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* ══════ E — FINANCIAL DETAILS ══════ */}
          <section>
            <SectionHeader letter="E" title="Financial Details" />
            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr style={{ backgroundColor: "#010073" }}>
                    <th className="px-3 py-3 text-left text-white font-medium text-xs" style={{ minWidth: "180px" }}>Field</th>
                    {financialYears.map(fy => (
                      <th key={fy} className="px-3 py-3 text-center text-white font-medium whitespace-nowrap text-xs" style={{ minWidth: "140px" }}>{fy}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    { label: "Annual Turnover (INR)", key: "turnover",     type: "number" },
                    { label: "Net Profit (INR)",       key: "netProfit",    type: "number" },
                  ].map(({ label, key, type }, rowIdx) => (
                    <tr key={key} className={rowIdx % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                      <td className="px-3 py-2 font-medium text-gray-700 text-xs border border-gray-200">{label}</td>
                      {financial.map((fin, fi) => (
                        <td key={fi} className="px-2 py-1.5 border border-gray-200">
                          <input
                            type={type}
                            value={(fin as any)[key]}
                            onChange={e => {
                              const updated = [...financial];
                              updated[fi] = { ...updated[fi], [key]: e.target.value };
                              setFinancial(updated);
                            }}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#010073]"
                            placeholder="0"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr className="bg-white">
                    <td className="px-3 py-2 font-medium text-gray-700 text-xs border border-gray-200">CA Certified</td>
                    {financial.map((fin, fi) => (
                      <td key={fi} className="px-2 py-1.5 border border-gray-200">
                        <select
                          value={fin.caCertified}
                          onChange={e => {
                            const updated = [...financial];
                            updated[fi] = { ...updated[fi], caCertified: e.target.value };
                            setFinancial(updated);
                          }}
                          className="w-full px-2 py-1 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#010073] bg-white"
                        >
                          <option value="">—</option>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </select>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* ══════ TECHNICAL CAPABILITY ══════ */}
          <section>
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg mb-4" style={{ backgroundColor: "#010073" }}>
              <span className="text-white font-semibold text-sm tracking-wide uppercase">Technical Capability (For Civil Vendors)</span>
            </div>

            {/* Equipment List */}
            <div className="mb-6">
              <SubHeader letter="a" title="Equipment List" />
              <div className="overflow-x-auto rounded-lg border border-gray-200">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: "#3d3d9e" }}>
                      {["Equipment Name", "Capacity", "Quantity", "Owned / Hired"].map(h => (
                        <th key={h} className="px-3 py-2.5 text-center text-white font-medium text-xs">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {equipmentList.map((eq, idx) => (
                      <tr key={idx} className={idx % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                        {[
                          { key: "name",       ph: "e.g. Excavator"  },
                          { key: "capacity",   ph: "e.g. 1.5 m³"    },
                          { key: "quantity",   ph: "e.g. 2"          },
                          { key: "ownedHired", ph: "Owned / Hired"   },
                        ].map(({ key, ph }) => (
                          <td key={key} className="px-2 py-1.5 border border-gray-200">
                            <input
                              type="text"
                              value={(eq as any)[key]}
                              onChange={e => {
                                const updated = [...equipmentList];
                                updated[idx] = { ...updated[idx], [key]: e.target.value };
                                setEquipmentList(updated);
                              }}
                              className="w-full px-2 py-1 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#010073]"
                              placeholder={ph}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Key Personnel */}
            <div>
              <SubHeader letter="b" title="Key Personnel" />
              <div className="space-y-3">
                {personnel.map((p, idx) => (
                  <div key={idx} className="grid grid-cols-1 md:grid-cols-4 gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg relative">
                    {personnel.length > 1 && (
                      <button type="button" onClick={() => setPersonnel(personnel.filter((_, i) => i !== idx))} className="absolute top-2 right-2 w-6 h-6 flex items-center justify-center rounded text-red-400 hover:bg-red-50 transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {[
                      { label: "Designation",         key: "designation"   },
                      { label: "Qualification",       key: "qualification" },
                      { label: "Years of Experience", key: "experience"    },
                      { label: "Certification",       key: "certification" },
                    ].map(({ label, key }) => (
                      <div key={key}>
                        <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
                        <input
                          type="text"
                          value={(p as any)[key]}
                          onChange={e => {
                            const updated = [...personnel];
                            updated[idx] = { ...updated[idx], [key]: e.target.value };
                            setPersonnel(updated);
                          }}
                          className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-[#010073]"
                          placeholder={label}
                        />
                      </div>
                    ))}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setPersonnel([...personnel, { designation: "", qualification: "", experience: "", certification: "" }])}
                  className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg text-white hover:opacity-90 transition-colors"
                  style={{ backgroundColor: "#0dc74b" }}
                >
                  <Plus className="w-3.5 h-3.5" /> Add Personnel
                </button>
              </div>
            </div>
          </section>

          {/* ══════ F — COMPLIANCE & DECLARATION ══════ */}
          <section>
            <SectionHeader letter="F" title="Compliance & Declaration" />
            <div className="rounded-lg border border-gray-200 overflow-hidden">
              <div className="grid grid-cols-2 px-4 py-2.5 text-xs font-semibold text-white" style={{ backgroundColor: "#010073" }}>
                <span>Compliance Item</span>
                <span className="text-right">Available (Yes / No)</span>
              </div>
              {complianceItems.map((item, idx) => (
                <div key={item} className={`flex items-center justify-between px-4 py-3 border-t border-gray-100 ${idx % 2 === 0 ? "bg-white" : "bg-gray-50"}`}>
                  <span className="text-sm text-gray-700">{item}</span>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={compliance[item]}
                      onChange={e => setCompliance(prev => ({ ...prev, [item]: e.target.checked }))}
                      className="w-4 h-4 accent-[#010073]"
                    />
                    <span className="text-xs font-medium text-gray-600">
                      {compliance[item] ? "✅ Yes — Please Attach Document" : "No"}
                    </span>
                  </label>
                </div>
              ))}
            </div>
          </section>

          {/* Actions */}
          <div className="flex gap-3 pt-2 sticky bottom-0 bg-white pb-1">
            <button type="button" onClick={onClose} className="flex-1 px-6 py-3 border-2 border-[#010073] rounded-lg text-sm font-medium text-[#010073] hover:bg-blue-50 transition-colors">
              Cancel
            </button>
            <button type="submit" className="flex-1 px-6 py-3 rounded-lg text-sm font-medium text-white transition-colors hover:opacity-90" style={{ backgroundColor: "#010073" }}>
              Submit Registration
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

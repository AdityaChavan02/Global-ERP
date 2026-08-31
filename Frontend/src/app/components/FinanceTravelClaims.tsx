import { useState, useMemo, useEffect } from "react";
import { Search, X, Plus, RefreshCw, Trash2, UserCheck } from "lucide-react";
import {
  getTravelClaims,
  createTravelClaim,
  deleteTravelClaim as deleteClaimApi,
  getMasterEmployees,
  TravelClaimRecord,
  MasterEmployee,
} from "../services/financeApi";

const fallbackClaims: TravelClaimRecord[] = [
  {
    id: "CLM-001",
    employeeName: "Aditya Sharma",
    employeeCode: "E001",
    projectCode: "PRJ-001",
    projectName: "Global-ERP",
    department: "Sales",
    expenseDate: "2026-07-05",
    expenseType: "Airfare",
    fromLocation: "Delhi",
    toLocation: "Mumbai",
    purpose: "Client review meeting",
    expenseAmount: 8500.0,
    clientBillable: "Yes",
    status: "Approved",
  },
  {
    id: "CLM-002",
    employeeName: "Priya Menon",
    employeeCode: "E002",
    projectCode: "PRJ-001",
    projectName: "Global-ERP",
    department: "Engineering",
    expenseDate: "2026-07-08",
    expenseType: "Hotel",
    fromLocation: "Mumbai",
    toLocation: "Mumbai",
    purpose: "Onsite client workshop",
    expenseAmount: 6200.0,
    clientBillable: "Yes",
    status: "Approved",
  },
  {
    id: "CLM-003",
    employeeName: "Karan Patel",
    employeeCode: "E005",
    projectCode: "PRJ-002",
    projectName: "Client Beta Rollout",
    department: "Operations",
    expenseDate: "2026-07-10",
    expenseType: "Taxi/Cab",
    fromLocation: "Pune",
    toLocation: "Pune",
    purpose: "Site visit",
    expenseAmount: 450.0,
    clientBillable: "No",
    status: "Approved",
  },
  {
    id: "CLM-004",
    employeeName: "Sana Khan",
    employeeCode: "E004",
    projectCode: "PRJ-002",
    projectName: "Client Beta Rollout",
    department: "Finance",
    expenseDate: "2026-07-12",
    expenseType: "Meals",
    fromLocation: "Bangalore",
    toLocation: "Bangalore",
    purpose: "Client workshop",
    expenseAmount: 1500.0,
    clientBillable: "Yes",
    status: "Pending",
  },
  {
    id: "CLM-005",
    employeeName: "Neha Iyer",
    employeeCode: "E006",
    projectCode: "PRJ-003",
    projectName: "Internal Ops",
    department: "HR",
    expenseDate: "2026-06-28",
    expenseType: "Train",
    fromLocation: "Delhi",
    toLocation: "Jaipur",
    purpose: "Internal audit visit",
    expenseAmount: 900.0,
    clientBillable: "No",
    status: "Approved",
  },
  {
    id: "CLM-006",
    employeeName: "Rahul Verma",
    employeeCode: "E003",
    projectCode: "PRJ-001",
    projectName: "Global-ERP",
    department: "Marketing",
    expenseDate: "2026-07-14",
    expenseType: "Visa",
    fromLocation: "Mumbai",
    toLocation: "Singapore",
    purpose: "Client site visit - overseas",
    expenseAmount: 120.0,
    clientBillable: "Yes",
    status: "Policy Flag",
  },
];

const expenseTypesList = [
  "Airfare",
  "Train",
  "Taxi/Cab",
  "Metro/Bus",
  "Fuel",
  "Mileage Reimbursement",
  "Hotel",
  "Meals",
  "Internet/Phone",
  "Visa",
  "Parking/Toll",
  "Miscellaneous",
];

const departmentList = ["Sales", "Engineering", "Marketing", "Finance", "Operations", "HR"];

export default function FinanceTravelClaims() {
  const [claims, setClaims] = useState<TravelClaimRecord[]>(fallbackClaims);
  const [masterEmployees, setMasterEmployees] = useState<MasterEmployee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(new Date().toLocaleTimeString());

  // Global Project & Date filters
  const [projectSearch, setProjectSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Existing table filters
  const [search, setSearch] = useState("");
  const [selectedDept, setSelectedDept] = useState("All");
  const [selectedExpenseType, setSelectedExpenseType] = useState("All");
  const [selectedBillable, setSelectedBillable] = useState("All");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [empSearch, setEmpSearch] = useState("");
  const [isEmpDropdownOpen, setIsEmpDropdownOpen] = useState(false);
  const [selectedEmpObj, setSelectedEmpObj] = useState<MasterEmployee | null>(null);

  const [formData, setFormData] = useState<Omit<TravelClaimRecord, "id">>({
    employeeName: "",
    employeeCode: "",
    projectCode: "PRJ-001",
    projectName: "Global-ERP",
    department: "Sales",
    expenseDate: new Date().toISOString().split("T")[0],
    expenseType: "Airfare",
    fromLocation: "",
    toLocation: "",
    purpose: "",
    expenseAmount: 0,
    clientBillable: "Yes",
    status: "Approved",
  });

  const loadData = async () => {
    setIsLoading(true);
    try {
      const claimRes = await getTravelClaims();
      if (claimRes.success && claimRes.claims.length > 0) {
        setClaims(claimRes.claims);
      }
      const empRes = await getMasterEmployees();
      if (empRes.success && empRes.employees.length > 0) {
        setMasterEmployees(empRes.employees);
      }
    } catch (err) {
      console.warn("Backend API offline/error, falling back to local database cache:", err);
    } finally {
      setIsLoading(false);
      setLastRefresh(new Date().toLocaleTimeString());
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredMasterEmployees = useMemo(() => {
    if (!empSearch.trim()) return masterEmployees;
    const q = empSearch.toLowerCase();
    return masterEmployees.filter(
      (e) =>
        e.employeeName.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        (e.department && e.department.toLowerCase().includes(q))
    );
  }, [masterEmployees, empSearch]);

  const handlePickEmp = (emp: MasterEmployee) => {
    setSelectedEmpObj(emp);
    setFormData((prev) => ({
      ...prev,
      employeeCode: emp.employeeCode,
      employeeName: emp.employeeName,
      department: emp.department || prev.department,
    }));
    setEmpSearch(emp.employeeName);
    setIsEmpDropdownOpen(false);
  };

  const handleAddClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await createTravelClaim({
        ...formData,
        expenseAmount: Number(formData.expenseAmount),
      });

      if (res.success && res.claim) {
        setClaims([res.claim, ...claims]);
      } else {
        const newClaim: TravelClaimRecord = {
          id: `CLM-${String(claims.length + 1).padStart(3, "0")}`,
          ...formData,
          expenseAmount: Number(formData.expenseAmount),
        };
        setClaims([newClaim, ...claims]);
      }
    } catch (err) {
      console.error("Failed to save claim:", err);
      const newClaim: TravelClaimRecord = {
        id: `CLM-${String(claims.length + 1).padStart(3, "0")}`,
        ...formData,
        expenseAmount: Number(formData.expenseAmount),
      };
      setClaims([newClaim, ...claims]);
    } finally {
      setIsModalOpen(false);
      setFormData({
        employeeName: "",
        employeeCode: "",
        projectCode: "PRJ-001",
        projectName: "Global-ERP",
        department: "Sales",
        expenseDate: new Date().toISOString().split("T")[0],
        expenseType: "Airfare",
        fromLocation: "",
        toLocation: "",
        purpose: "",
        expenseAmount: 0,
        clientBillable: "Yes",
        status: "Approved",
      });
    }
  };

  const handleDeleteClaim = async (id: string) => {
    try {
      await deleteClaimApi(id);
    } catch (err) {
      console.warn("Could not delete from remote DB:", err);
    } finally {
      setClaims(claims.filter((c) => c.id !== id));
    }
  };

  const filteredClaims = useMemo(() => {
    return claims.filter((c) => {
      // Global filters
      const pq = projectSearch.toLowerCase();
      const matchProject =
        !pq ||
        c.projectName.toLowerCase().includes(pq) ||
        c.projectCode.toLowerCase().includes(pq);

      let matchDate = true;
      if (fromDate) {
        matchDate = matchDate && new Date(c.expenseDate) >= new Date(fromDate);
      }
      if (toDate) {
        matchDate = matchDate && new Date(c.expenseDate) <= new Date(toDate);
      }

      // Existing table filters
      const sq = search.toLowerCase();
      const matchSearch =
        !sq ||
        c.employeeName.toLowerCase().includes(sq) ||
        c.employeeCode.toLowerCase().includes(sq) ||
        c.projectName.toLowerCase().includes(sq) ||
        c.projectCode.toLowerCase().includes(sq) ||
        c.purpose.toLowerCase().includes(sq);

      const matchDept = selectedDept === "All" || c.department === selectedDept;
      const matchExpense = selectedExpenseType === "All" || c.expenseType === selectedExpenseType;
      const matchBillable = selectedBillable === "All" || c.clientBillable === selectedBillable;

      return matchProject && matchDate && matchSearch && matchDept && matchExpense && matchBillable;
    });
  }, [claims, projectSearch, fromDate, toDate, search, selectedDept, selectedExpenseType, selectedBillable]);

  return (
    <div className="bg-slate-50 font-sans text-slate-800 min-h-screen flex flex-col">
      <header className="bg-white border-b border-slate-200 shadow-sm px-6 py-4 flex items-center justify-between">
        <h1 className="text-lg font-bold text-slate-900 tracking-wide">Travel Claims Data Entry</h1>
        <div className="flex items-center gap-3">
          <button
            onClick={loadData}
            title="Refresh from PostgreSQL Database"
            className="flex items-center gap-1.5 text-slate-500 hover:text-[#010073] text-xs mr-2 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Refreshed {lastRefresh}</span>
          </button>
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-[#0dc74b] text-white border border-[#0dc74b]/20 rounded-lg text-xs font-bold hover:bg-[#0bb243] transition-all shadow-md cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Travel Claim
          </button>
        </div>
      </header>

      {/* Global Filter Section */}
      <div className="bg-white px-6 py-3 border-b border-slate-200 flex flex-wrap items-center gap-4">
        <div className="relative w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={projectSearch}
            onChange={(e) => setProjectSearch(e.target.value)}
            placeholder="Search Project (Name or Code)…"
            className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#010073]"
          />
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-slate-500">Date Range:</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-2 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#010073]"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-2 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#010073]"
          />
        </div>
        {(projectSearch || fromDate || toDate) && (
          <button
            onClick={() => {
              setProjectSearch("");
              setFromDate("");
              setToDate("");
            }}
            className="flex items-center gap-1 px-2 py-1 text-xs font-semibold text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded transition-colors border border-slate-200"
          >
            <X className="w-3 h-3" /> Clear Filters
          </button>
        )}
      </div>

      <main className="flex-1 p-6 lg:p-8 max-w-[1700px] mx-auto w-full space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl py-3.5 px-6 shadow-sm border-l-4 border-l-[#010073]">
          <h2 className="text-lg font-bold tracking-wide uppercase text-slate-900">
            Travel Claims List
          </h2>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Employee, Code, Project, Purpose…"
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#010073] bg-white font-medium"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500 uppercase">Dept:</span>
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-[#010073]"
            >
              <option value="All">All Departments</option>
              {departmentList.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500 uppercase">Expense:</span>
            <select
              value={selectedExpenseType}
              onChange={(e) => setSelectedExpenseType(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-[#010073]"
            >
              <option value="All">All Types</option>
              {expenseTypesList.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500 uppercase">Billable:</span>
            <select
              value={selectedBillable}
              onChange={(e) => setSelectedBillable(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-[#010073]"
            >
              <option value="All">All</option>
              <option value="Yes">Billable (Yes)</option>
              <option value="No">Non-Billable (No)</option>
            </select>
          </div>

          {(search || selectedDept !== "All" || selectedExpenseType !== "All" || selectedBillable !== "All") && (
            <button
              onClick={() => {
                setSearch("");
                setSelectedDept("All");
                setSelectedExpenseType("All");
                setSelectedBillable("All");
              }}
              className="flex items-center gap-1 px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors border border-slate-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Clear Details
            </button>
          )}

          <span className="ml-auto text-xs font-bold text-[#010073] font-mono">
            Showing {filteredClaims.length} of {claims.length} claims
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  {[
                    "Employee Name",
                    "Employee Code",
                    "Project Code",
                    "Project Name",
                    "Department",
                    "Expense Date",
                    "Expense Type",
                    "From",
                    "To",
                    "Purpose",
                    "Expense Amount (₹)",
                    "Client Billable",
                    "Actions",
                  ].map((col) => (
                    <th
                      key={col}
                      className="px-4 py-3.5 text-[11px] font-bold uppercase tracking-wider text-left border-r border-slate-200 last:border-r-0 whitespace-nowrap"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredClaims.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="px-4 py-12 text-center text-slate-400 font-semibold">
                      No travel claims match your filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredClaims.map((claim, idx) => (
                    <tr
                      key={claim.id}
                      className={`transition-colors hover:bg-blue-50/50 ${
                        idx % 2 === 0 ? "bg-white" : "bg-slate-50/60"
                      }`}
                    >
                      <td className="px-4 py-3.5 font-bold text-slate-900 whitespace-nowrap">
                        {claim.employeeName}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-slate-600 font-semibold whitespace-nowrap">
                        {claim.employeeCode}
                      </td>
                      <td className="px-4 py-3.5 font-mono font-bold text-[#010073] bg-blue-50 px-2 py-0.5 rounded border border-blue-200 whitespace-nowrap">
                        {claim.projectCode}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-800 whitespace-nowrap">
                        {claim.projectName}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-700 whitespace-nowrap">
                        {claim.department}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 font-mono whitespace-nowrap">
                        {claim.expenseDate}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100 whitespace-nowrap">
                        {claim.expenseType}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">{claim.fromLocation}</td>
                      <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">{claim.toLocation}</td>
                      <td className="px-4 py-3.5 text-slate-600 max-w-[200px] truncate" title={claim.purpose}>
                        {claim.purpose}
                      </td>
                      <td className="px-4 py-3.5 font-mono font-extrabold text-slate-900 bg-blue-50/40 whitespace-nowrap">
                        ₹{Number(claim.expenseAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                            claim.clientBillable === "Yes"
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                              : "bg-slate-100 text-slate-600 border border-slate-300"
                          }`}
                        >
                          {claim.clientBillable}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <button
                          onClick={() => handleDeleteClaim(claim.id)}
                          className="p-1 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                          title="Delete claim from database"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-6 py-3 bg-slate-100 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>PostgreSQL Travel Claims Master Ledger (`travel_claims`)</span>
            <span className="font-mono">
              Total Reimbursable Displayed: ₹
              {filteredClaims.reduce((acc, c) => acc + Number(c.expenseAmount || 0), 0).toLocaleString("en-IN", {
                minimumFractionDigits: 2,
              })}
            </span>
          </div>
        </div>
      </main>

      {isModalOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl border border-slate-200 overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-white border-b border-slate-200 p-5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold tracking-wide text-slate-900">Add New Travel Claim (PostgreSQL DB)</h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddClaim} className="p-6 space-y-4 text-xs">
              {masterEmployees.length > 0 && (
                <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-3.5 space-y-2 relative">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-emerald-900 uppercase text-[11px] flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-emerald-700" /> Master Employee Directory Search
                    </label>
                    <span className="text-[10px] font-bold text-emerald-700 font-mono">
                      {masterEmployees.length} Total Employees
                    </span>
                  </div>

                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-600" />
                    <input
                      type="text"
                      value={empSearch}
                      onFocus={() => setIsEmpDropdownOpen(true)}
                      onChange={(e) => {
                        setEmpSearch(e.target.value);
                        setIsEmpDropdownOpen(true);
                      }}
                      placeholder="Type employee name or code (e.g. contributor, EMP001)..."
                      className="w-full pl-9 pr-8 py-2.5 border border-emerald-300 rounded-lg text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 text-slate-800 shadow-sm"
                    />
                    {empSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setEmpSearch("");
                          setSelectedEmpObj(null);
                          setIsEmpDropdownOpen(false);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {isEmpDropdownOpen && (
                    <div className="absolute left-3 right-3 top-[76px] z-50 bg-white border border-slate-300 rounded-xl shadow-2xl max-h-64 overflow-y-auto divide-y divide-slate-100 animate-in fade-in slide-in-from-top-2 duration-150">
                      <div className="p-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        <span>Matching Employees ({filteredMasterEmployees.length})</span>
                        <button
                          type="button"
                          onClick={() => setIsEmpDropdownOpen(false)}
                          className="text-slate-400 hover:text-slate-700 font-bold"
                        >
                          Close ✕
                        </button>
                      </div>

                      {filteredMasterEmployees.length === 0 ? (
                        <div className="p-4 text-center text-slate-400 font-medium">
                          No employees matching "{empSearch}"
                        </div>
                      ) : (
                        filteredMasterEmployees.map((emp) => (
                          <div
                            key={emp.employeeCode}
                            onClick={() => handlePickEmp(emp)}
                            className="p-3 hover:bg-emerald-50 cursor-pointer transition-colors flex items-center justify-between group"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-[#010073] text-white flex items-center justify-center font-bold text-xs font-mono shadow-sm">
                                {emp.employeeName.substring(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <p className="font-bold text-slate-900 text-xs group-hover:text-emerald-900">
                                  {emp.employeeName}
                                </p>
                                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                  {emp.department} • {emp.designation || "Staff"}
                                </p>
                              </div>
                            </div>
                            <span className="font-mono text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded border border-emerald-300">
                              {emp.employeeCode}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {selectedEmpObj && (
                    <div className="bg-emerald-100/90 border border-emerald-300 text-emerald-900 px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between mt-1">
                      <span>
                        ✓ Linked Master Employee: <strong>{selectedEmpObj.employeeName}</strong> ({selectedEmpObj.employeeCode}) — {selectedEmpObj.department}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1 uppercase">Employee Name</label>
                  <input
                    type="text"
                    required
                    value={formData.employeeName}
                    onChange={(e) => setFormData({ ...formData, employeeName: e.target.value })}
                    placeholder="e.g. Aditya Sharma"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 uppercase">Employee Code</label>
                  <input
                    type="text"
                    required
                    value={formData.employeeCode}
                    onChange={(e) => setFormData({ ...formData, employeeCode: e.target.value })}
                    placeholder="e.g. E001"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 uppercase">Project Code</label>
                  <input
                    type="text"
                    required
                    value={formData.projectCode}
                    onChange={(e) => setFormData({ ...formData, projectCode: e.target.value })}
                    placeholder="e.g. PRJ-001"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 uppercase">Project Name</label>
                  <input
                    type="text"
                    required
                    value={formData.projectName}
                    onChange={(e) => setFormData({ ...formData, projectName: e.target.value })}
                    placeholder="e.g. Global-ERP"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 uppercase">Department</label>
                  <select
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] bg-white font-semibold"
                  >
                    {departmentList.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 uppercase">Expense Type</label>
                  <select
                    value={formData.expenseType}
                    onChange={(e) => setFormData({ ...formData, expenseType: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] bg-white font-semibold"
                  >
                    {expenseTypesList.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 uppercase">From Location</label>
                  <input
                    type="text"
                    required
                    value={formData.fromLocation}
                    onChange={(e) => setFormData({ ...formData, fromLocation: e.target.value })}
                    placeholder="e.g. Delhi"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 uppercase">To Location</label>
                  <input
                    type="text"
                    required
                    value={formData.toLocation}
                    onChange={(e) => setFormData({ ...formData, toLocation: e.target.value })}
                    placeholder="e.g. Mumbai"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 uppercase">Expense Date</label>
                  <input
                    type="date"
                    required
                    value={formData.expenseDate}
                    onChange={(e) => setFormData({ ...formData, expenseDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 uppercase">Expense Amount (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.expenseAmount}
                    onChange={(e) => setFormData({ ...formData, expenseAmount: Number(e.target.value) })}
                    placeholder="e.g. 8500.00"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 uppercase">Client Billable</label>
                  <select
                    value={formData.clientBillable}
                    onChange={(e) => setFormData({ ...formData, clientBillable: e.target.value as "Yes" | "No" })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] bg-white font-semibold"
                  >
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 uppercase">Purpose of Visit</label>
                  <input
                    type="text"
                    required
                    value={formData.purpose}
                    onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                    placeholder="e.g. Client review meeting"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073]"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 font-semibold hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#010073] text-white font-bold rounded-lg hover:bg-[#000055] transition-colors shadow-md cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

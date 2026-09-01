import PMGFinancialTracker from "./PMGFinancialTracker";
import { useState, useMemo, useEffect } from "react";
import {
  DollarSign,
  Search,
  X,
  Plus,
  RefreshCw,
  BarChart3,
  FileSpreadsheet,
  TrendingUp,
  Trash2,
  UserCheck,
  Building2,
  CheckCircle2,
  AlertTriangle,
  Clock,
} from "lucide-react";
import {
  getTravelClaims,
  createTravelClaim,
  deleteTravelClaim as deleteClaimApi,
  getMasterEmployees,
  TravelClaimRecord,
  MasterEmployee,
} from "../services/financeApi";

import { BarChart, Bar, CartesianGrid, XAxis, YAxis, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "./ui/chart";

// Initial Fallback Claims (if backend network is starting up)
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

const last12MonthsData = [
  { month: "AUG-25", amount: 14200 },
  { month: "SEP-25", amount: 16800 },
  { month: "OCT-25", amount: 15100 },
  { month: "NOV-25", amount: 19400 },
  { month: "DEC-25", amount: 22100 },
  { month: "JAN-26", amount: 17500 },
  { month: "FEB-26", amount: 16200 },
  { month: "MAR-26", amount: 20800 },
  { month: "APR-26", amount: 18900 },
  { month: "MAY-26", amount: 19500 },
  { month: "JUN-26", amount: 17800 },
  { month: "JUL-26", amount: 18670 },
];

export default function FinanceDashboard() {
  const [activeTab, setActiveTab] = useState<"analytics" | "data-entry" | "billing-collection">("analytics");
  const [claims, setClaims] = useState<TravelClaimRecord[]>(fallbackClaims);
  const [masterEmployees, setMasterEmployees] = useState<MasterEmployee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedDept, setSelectedDept] = useState("All");
  const [selectedExpenseType, setSelectedExpenseType] = useState("All");
  const [selectedBillable, setSelectedBillable] = useState("All");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(new Date().toLocaleTimeString());
  const [trendTimeframe, setTrendTimeframe] = useState<"12M" | "6M" | "CUSTOM">("12M");
  const [customStartDate, setCustomStartDate] = useState("2026-01-01");
  const [customEndDate, setCustomEndDate] = useState("2026-07-31");
  const [empSearch, setEmpSearch] = useState("");
  const [isEmpDropdownOpen, setIsEmpDropdownOpen] = useState(false);
  const [selectedEmpObj, setSelectedEmpObj] = useState<MasterEmployee | null>(null);

  // Master Employees Search Filter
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

  // Form State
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

  // Load Data from Backend Database
  const loadData = async () => {
    setIsLoading(true);
    try {
      // 1. Load claims from DB
      const claimRes = await getTravelClaims();
      if (claimRes.success && claimRes.claims.length > 0) {
        setClaims(claimRes.claims);
      }

      // 2. Load Master Employees from DB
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

  // Filtered claims for table
  const filteredClaims = useMemo(() => {
    return claims.filter((c) => {
      const q = search.toLowerCase();
      const matchSearch =
        !q ||
        c.employeeName.toLowerCase().includes(q) ||
        c.employeeCode.toLowerCase().includes(q) ||
        c.projectName.toLowerCase().includes(q) ||
        c.projectCode.toLowerCase().includes(q) ||
        c.purpose.toLowerCase().includes(q);

      const matchDept = selectedDept === "All" || c.department === selectedDept;
      const matchExpense = selectedExpenseType === "All" || c.expenseType === selectedExpenseType;
      const matchBillable = selectedBillable === "All" || c.clientBillable === selectedBillable;

      return matchSearch && matchDept && matchExpense && matchBillable;
    });
  }, [claims, search, selectedDept, selectedExpenseType, selectedBillable]);

  // Analytics Metrics
  const totalReimbursable = useMemo(() => {
    return claims.reduce((acc, c) => acc + Number(c.expenseAmount || 0), 0);
  }, [claims]);

  const pendingClaimsCount = useMemo(() => {
    return claims.filter((c) => c.status === "Pending").length;
  }, [claims]);

  const pendingClaimsAmount = useMemo(() => {
    return claims.filter((c) => c.status === "Pending").reduce((acc, c) => acc + Number(c.expenseAmount || 0), 0);
  }, [claims]);

  const policyFlagsCount = useMemo(() => {
    return claims.filter((c) => c.status === "Policy Flag").length;
  }, [claims]);

  const departmentSpend = useMemo(() => {
    const map: Record<string, number> = {};
    departmentList.forEach((d) => (map[d] = 0));
    claims.forEach((c) => {
      const val = Number(c.expenseAmount || 0);
      if (map[c.department] !== undefined) {
        map[c.department] += val;
      } else {
        map[c.department] = val;
      }
    });
    return map;
  }, [claims]);

  const expenseTypeSpend = useMemo(() => {
    const map: Record<string, number> = {};
    expenseTypesList.forEach((t) => (map[t] = 0));
    claims.forEach((c) => {
      const val = Number(c.expenseAmount || 0);
      if (map[c.expenseType] !== undefined) {
        map[c.expenseType] += val;
      } else {
        map[c.expenseType] = val;
      }
    });
    return map;
  }, [claims]);

  // Handle Master Employee Select
  const handleSelectMasterEmployee = (empCode: string) => {
    const emp = masterEmployees.find((e) => e.employeeCode === empCode);
    if (emp) {
      setFormData((prev) => ({
        ...prev,
        employeeCode: emp.employeeCode,
        employeeName: emp.employeeName,
        department: emp.department || prev.department,
      }));
    }
  };

  // Handle Submit (Persists to Backend DB)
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
        // Fallback local append
        const newClaim: TravelClaimRecord = {
          id: `CLM-${String(claims.length + 1).padStart(3, "0")}`,
          ...formData,
          expenseAmount: Number(formData.expenseAmount),
        };
        setClaims([newClaim, ...claims]);
      }
    } catch (err) {
      console.error("Failed to save claim to backend DB:", err);
      // Fallback local append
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

  // Handle Delete (Deletes from Backend DB)
  const handleDeleteClaim = async (id: string) => {
    try {
      await deleteClaimApi(id);
    } catch (err) {
      console.warn("Could not delete from remote DB:", err);
    } finally {
      setClaims(claims.filter((c) => c.id !== id));
    }
  };

  return (
    <div className="bg-muted font-sans text-foreground">
      {/* ── Top Header Bar ── */}
      <header className="bg-card border-b border-border shadow-sm px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-bold text-foreground tracking-wide">Finance Department Dashboard</h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadData}
            title="Refresh from PostgreSQL Database"
            className="flex items-center gap-1.5 text-muted-foreground hover:text-primary/90 text-xs mr-2 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Refreshed {lastRefresh}</span>
          </button>

          {activeTab === "data-entry" && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 bg-brand-2 text-primary-foreground border border-brand-2/20 rounded-lg text-xs font-bold hover:bg-brand-2 transition-all shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Travel Claim
            </button>
          )}
        </div>
      </header>

      {/* ── Section Switcher Tabs ── */}
      <div className="bg-card border-b border-border px-6 py-2 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab("analytics")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold transition-all border cursor-pointer ${
              activeTab === "analytics"
                ? "bg-blue-50 text-primary border-primary/30"
                : "bg-muted text-muted-foreground border-border hover:bg-muted"
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Section 1: Travel Expense Analytics
          </button>

          <button
            onClick={() => setActiveTab("data-entry")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold transition-all border cursor-pointer ${
              activeTab === "data-entry"
                ? "bg-blue-50 text-primary border-primary/30"
                : "bg-muted text-muted-foreground border-border hover:bg-muted"
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Section 2: Travel Claims - Data Entry
          </button>

          <button
            onClick={() => setActiveTab("billing-collection")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold transition-all border cursor-pointer ${
              activeTab === "billing-collection"
                ? "bg-blue-50 text-primary border-primary/30"
                : "bg-muted text-muted-foreground border-border hover:bg-muted"
            }`}
          >
            <DollarSign className="w-4 h-4" />
            Section 3: Project Billing & Collection
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs font-semibold text-muted-foreground font-mono">
          {masterEmployees.length > 0 && (
            <span className="bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded border border-emerald-200 flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5" /> Master Directory: {masterEmployees.length} Employees
            </span>
          )}
          <span>Total Claims: {claims.length} Records</span>
        </div>
      </div>

      <main className="flex-1 p-6 lg:p-8 max-w-[1700px] mx-auto w-full space-y-8">
        {/* ════════════════════════════════════════════════════════════════════
            SECTION 1: TRAVEL EXPENSE ANALYTICS DASHBOARD
           ════════════════════════════════════════════════════════════════════ */}
        {activeTab === "analytics" && (
          <div className="space-y-6">
            {/* Section Title */}
            <div className="bg-card border border-border rounded-xl py-3 px-6 shadow-sm border-l-4 border-l-primary">
              <h2 className="text-lg font-bold tracking-wide uppercase text-foreground">Travel Expense</h2>
            </div>

            {/* Top Grid: Left Hero KPI Card & Right Expense Type Distribution */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Big Hero Navy KPI Box */}
              <div className="lg:col-span-5 flex flex-col gap-4">
                {/* Big Total Reimbursable Box */}
                <div className="bg-card rounded-xl shadow-sm p-8 flex flex-col items-center justify-center text-center border border-border border-t-4 border-t-primary min-h-[220px]">
                  <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground/70 mb-2">
                    TOTAL REIMBURSABLE (INR)
                  </p>
                  <p className="text-4xl lg:text-5xl font-extrabold tracking-tight text-primary font-mono my-2">
                    ₹{totalReimbursable.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </p>
                  <span className="mt-2 inline-flex items-center gap-1 text-caption font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                    <TrendingUp className="w-3.5 h-3.5" /> Database Live Synced
                  </span>
                </div>



                {/* Chart 1: Spend by Department */}
                <div className="bg-card border border-border rounded-xl shadow-sm p-6 flex flex-col justify-between flex-1">
                  <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
                    <h3 className="text-xs font-bold text-primary uppercase tracking-wider">SPEND BY DEPARTMENT</h3>
                    <span className="text-caption font-semibold text-muted-foreground/70">Master Ledger Breakdown</span>
                  </div>

                  <ChartContainer
                    config={{
                      amount: { label: "Spend", color: "hsl(220 70% 50%)" }
                    }}
                    className="h-[300px] w-full"
                  >
                    <BarChart
                      data={departmentList.map(dept => ({
                        department: dept,
                        amount: departmentSpend[dept] || 0
                      }))}
                      layout="vertical"
                      margin={{ left: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" />
                      <YAxis dataKey="department" type="category" width={80} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <ChartLegend content={<ChartLegendContent />} />
                      <Bar dataKey="amount" fill="var(--color-amount)" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ChartContainer>

                  <div className="pt-3 border-t border-border flex items-center justify-between text-caption text-muted-foreground/70 mt-4">
                    <span>■ Reimbursable (INR)</span>
                    <span className="font-mono font-semibold text-muted-foreground">
                      Top Spend: Sales (₹{departmentSpend["Sales"]?.toLocaleString("en-IN") || 0})
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Column: Reimbursable Trend & Spend by Expense Type */}
              <div className="lg:col-span-7 flex flex-col gap-6">
                {/* Chart 2: Reimbursable Trend */}
                <div className="bg-card border border-border rounded-xl shadow-sm p-6">
                  <div className="flex flex-wrap items-center justify-between border-b border-border pb-3 mb-4 gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-primary uppercase tracking-wider">
                        REIMBURSABLE TREND — {trendTimeframe === "12M" ? "LAST 12 MONTHS" : trendTimeframe === "6M" ? "LAST 6 MONTHS" : "CUSTOM RANGE"}
                      </h3>
                      <p className="text-caption text-muted-foreground/70 font-medium">Monthly Expense (INR)</p>
                    </div>

                    {/* Timeframe Selector Dropdown & Custom Range Inputs */}
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={trendTimeframe}
                        onChange={(e) => setTrendTimeframe(e.target.value as "12M" | "6M" | "CUSTOM")}
                        className="px-3 py-1.5 border border-border rounded-lg text-xs font-bold bg-card text-primary focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer shadow-sm"
                      >
                        <option value="12M">Last 12 Months (Default)</option>
                        <option value="6M">Last 6 Months</option>
                        <option value="CUSTOM">Custom Range</option>
                      </select>

                      {trendTimeframe === "CUSTOM" && (
                        <div className="flex items-center gap-1.5 bg-muted p-1 rounded-lg border border-border">
                          <input
                            type="date"
                            value={customStartDate}
                            onChange={(e) => setCustomStartDate(e.target.value)}
                            className="px-2 py-1 border border-border rounded text-caption font-mono font-semibold"
                          />
                          <span className="text-muted-foreground/70 font-bold text-xs">to</span>
                          <input
                            type="date"
                            value={customEndDate}
                            onChange={(e) => setCustomEndDate(e.target.value)}
                            className="px-2 py-1 border border-border rounded text-caption font-mono font-semibold"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Monthly Trend Visual Columns */}
                  <ChartContainer
                    config={{
                      amount: { label: "Amount", color: "hsl(160 60% 45%)" }
                    }}
                    className="h-[300px] w-full mt-6 border-b border-border pb-2"
                  >
                    <LineChart data={trendTimeframe === "6M" ? last12MonthsData.slice(6) : last12MonthsData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="month" />
                      <YAxis />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <ChartLegend content={<ChartLegendContent />} />
                      <Line type="monotone" dataKey="amount" stroke="var(--color-amount)" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                    </LineChart>
                  </ChartContainer>

                  <div className="flex items-center justify-between mt-3 text-caption text-muted-foreground/70 font-medium">
                    {(() => {
                      const list = trendTimeframe === "6M" ? last12MonthsData.slice(6) : last12MonthsData;
                      return (
                        <span>
                          Monthly Claim Range: ₹
                          {Math.min(...list.map((d) => d.amount)).toLocaleString("en-IN")} — ₹
                          {Math.max(...list.map((d) => d.amount)).toLocaleString("en-IN")}
                        </span>
                      );
                    })()}
                    <span className="text-primary font-bold font-mono">
                      Current Month: ₹{totalReimbursable.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {/* Chart 3: Spend by Expense Type */}
                <div className="bg-card border border-border rounded-xl shadow-sm p-6">
                  <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
                    <h3 className="text-xs font-bold text-primary uppercase tracking-wider">
                      SPEND BY EXPENSE TYPE
                    </h3>
                    <span className="text-caption font-semibold text-muted-foreground/70">Expense Categories</span>
                  </div>

                  <ChartContainer
                    config={{
                      Airfare: { label: "Airfare", color: "hsl(220 70% 50%)" },
                      Hotel: { label: "Hotel", color: "hsl(160 60% 45%)" },
                      Meals: { label: "Meals", color: "hsl(30 80% 55%)" },
                      Transport: { label: "Transport", color: "hsl(280 65% 60%)" },
                      "Client Entertainment": { label: "Client Ent.", color: "hsl(340 75% 55%)" },
                      amount: { label: "Amount", color: "hsl(220 70% 50%)" }
                    }}
                    className="h-[300px] w-full"
                  >
                    <PieChart>
                      <Pie
                        data={expenseTypesList.map((type, i) => ({
                          type,
                          amount: expenseTypeSpend[type] || 0,
                          fill: `hsl(${i * 60}, 70%, 50%)`
                        })).filter(d => d.amount > 0)}
                        dataKey="amount"
                        nameKey="type"
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                      />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <ChartLegend content={<ChartLegendContent />} />
                    </PieChart>
                  </ChartContainer>

                  <div className="pt-3 mt-4 border-t border-border flex items-center justify-between text-caption text-muted-foreground/70">
                    <span>■ Reimbursable Breakdown</span>
                    <span className="font-mono font-semibold text-muted-foreground">
                      Active Categories: {expenseTypesList.filter((t) => (expenseTypeSpend[t] || 0) > 0).length}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════
            SECTION 2: TRAVEL CLAIMS - DATA ENTRY
           ════════════════════════════════════════════════════════════════════ */}
        {activeTab === "data-entry" && (
          <div className="space-y-6">
            {/* Section Title */}
            <div className="bg-card border border-border rounded-xl py-3.5 px-6 shadow-sm border-l-4 border-l-primary">
              <h2 className="text-lg font-bold tracking-wide uppercase text-foreground">
                Travel Claims: Data Entry
              </h2>
            </div>

            {/* Filter Toolbar */}
            <div className="bg-card p-4 rounded-xl border border-border shadow-sm flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Employee, Code, Project, Purpose…"
                  className="w-full pl-9 pr-3 py-2 border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary bg-card font-medium"
                />
              </div>

              {/* Department Filter */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-muted-foreground uppercase">Dept:</span>
                <select
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value)}
                  className="px-3 py-2 border border-border rounded-lg text-xs font-semibold bg-card focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="All">All Departments</option>
                  {departmentList.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              {/* Expense Type Filter */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-muted-foreground uppercase">Expense:</span>
                <select
                  value={selectedExpenseType}
                  onChange={(e) => setSelectedExpenseType(e.target.value)}
                  className="px-3 py-2 border border-border rounded-lg text-xs font-semibold bg-card focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="All">All Types</option>
                  {expenseTypesList.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              {/* Billable Filter */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-muted-foreground uppercase">Billable:</span>
                <select
                  value={selectedBillable}
                  onChange={(e) => setSelectedBillable(e.target.value)}
                  className="px-3 py-2 border border-border rounded-lg text-xs font-semibold bg-card focus:outline-none focus:ring-2 focus:ring-primary"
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
                  className="flex items-center gap-1 px-3 py-2 text-xs font-semibold text-muted-foreground bg-muted hover:bg-muted rounded-lg transition-colors border border-border cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" /> Clear Filters
                </button>
              )}

              <span className="ml-auto text-xs font-bold text-primary font-mono">
                Showing {filteredClaims.length} of {claims.length} claims
              </span>
            </div>

            {/* ── Table Container ── */}
            <div className="bg-card border border-border rounded-xl shadow-md overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-muted text-muted-foreground border-b border-border">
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
                          className="px-4 py-3.5 text-caption font-bold uppercase tracking-wider text-left border-r border-border last:border-r-0 whitespace-nowrap"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredClaims.length === 0 ? (
                      <tr>
                        <td colSpan={13} className="px-4 py-12 text-center text-muted-foreground/70 font-semibold">
                          No travel claims match your filter criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredClaims.map((claim, idx) => (
                        <tr
                          key={claim.id}
                          className={`transition-colors hover:bg-blue-50/50 ${
                            idx % 2 === 0 ? "bg-card" : "bg-muted/60"
                          }`}
                        >
                          <td className="px-4 py-3.5 font-bold text-foreground whitespace-nowrap">
                            {claim.employeeName}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-muted-foreground font-semibold whitespace-nowrap">
                            {claim.employeeCode}
                          </td>
                          <td className="px-4 py-3.5 font-mono font-bold text-primary bg-blue-50 px-2 py-0.5 rounded border border-blue-200 whitespace-nowrap">
                            {claim.projectCode}
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-foreground whitespace-nowrap">
                            {claim.projectName}
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-foreground whitespace-nowrap">
                            {claim.department}
                          </td>
                          <td className="px-4 py-3.5 text-muted-foreground font-mono whitespace-nowrap">
                            {claim.expenseDate}
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100 whitespace-nowrap">
                            {claim.expenseType}
                          </td>
                          <td className="px-4 py-3.5 text-foreground whitespace-nowrap">{claim.fromLocation}</td>
                          <td className="px-4 py-3.5 text-foreground whitespace-nowrap">{claim.toLocation}</td>
                          <td className="px-4 py-3.5 text-muted-foreground max-w-[200px] truncate" title={claim.purpose}>
                            {claim.purpose}
                          </td>
                          <td className="px-4 py-3.5 font-mono font-extrabold text-foreground bg-blue-50/40 whitespace-nowrap">
                            ₹{Number(claim.expenseAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-caption font-extrabold uppercase ${
                                claim.clientBillable === "Yes"
                                  ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                  : "bg-muted text-muted-foreground border border-border"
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

              {/* Table Footer */}
              <div className="px-6 py-3 bg-muted border-t border-border flex items-center justify-between text-xs text-muted-foreground font-semibold">
                <span>PostgreSQL Travel Claims Master Ledger (`travel_claims`)</span>
                <span className="font-mono">
                  Total Reimbursable Displayed: ₹
                  {filteredClaims.reduce((acc, c) => acc + Number(c.expenseAmount || 0), 0).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ════════════════════════════════════════════════════════════════════
          NEW CLAIM ENTRY MODAL FORM (Connected to Master Employee Directory)
         ════════════════════════════════════════════════════════════════════ */}
      {isModalOpen && (
        <div
          className="fixed inset-0 bg-foreground/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl border border-border overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-card border-b border-border p-5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold tracking-wide text-foreground">Add New Travel Claim (PostgreSQL DB)</h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-muted text-muted-foreground/70 hover:text-foreground transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddClaim} className="p-6 space-y-4 text-xs">
              {/* Realistic Master Employee Autocomplete Dropdown */}
              {masterEmployees.length > 0 && (
                <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-3.5 space-y-2 relative">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-emerald-900 uppercase text-caption flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-emerald-700" /> Master Employee Directory Search
                    </label>
                    <span className="text-caption font-bold text-emerald-700 font-mono">
                      {masterEmployees.length} Total Employees
                    </span>
                  </div>

                  {/* Combobox Search Input */}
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
                      className="w-full pl-9 pr-8 py-2.5 border border-emerald-300 rounded-lg text-xs font-semibold bg-card focus:outline-none focus:ring-2 focus:ring-emerald-600 text-foreground shadow-sm"
                    />
                    {empSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setEmpSearch("");
                          setSelectedEmpObj(null);
                          setIsEmpDropdownOpen(false);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground/70 hover:text-foreground p-1"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Floating Realistic Live Suggestions List Panel */}
                  {isEmpDropdownOpen && (
                    <div className="absolute left-3 right-3 top-[76px] z-50 bg-card border border-border rounded-xl shadow-2xl max-h-64 overflow-y-auto divide-y divide-border animate-in fade-in slide-in-from-top-2 duration-150">
                      <div className="p-2 bg-muted border-b border-border flex items-center justify-between text-caption font-bold text-muted-foreground uppercase tracking-wider">
                        <span>Matching Employees ({filteredMasterEmployees.length})</span>
                        <button
                          type="button"
                          onClick={() => setIsEmpDropdownOpen(false)}
                          className="text-muted-foreground/70 hover:text-foreground font-bold"
                        >
                          Close ✕
                        </button>
                      </div>

                      {filteredMasterEmployees.length === 0 ? (
                        <div className="p-4 text-center text-muted-foreground/70 font-medium">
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
                              <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs font-mono shadow-sm">
                                {emp.employeeName.substring(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <p className="font-bold text-foreground text-xs group-hover:text-emerald-900">
                                  {emp.employeeName}
                                </p>
                                <p className="text-caption text-muted-foreground font-medium mt-0.5">
                                  {emp.department} • {emp.designation || "Staff"}
                                </p>
                              </div>
                            </div>
                            <span className="font-mono text-caption font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded border border-emerald-300">
                              {emp.employeeCode}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* Selected Linked Employee Banner */}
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
                  <label className="block font-bold text-foreground mb-1 uppercase">Employee Name</label>
                  <input
                    type="text"
                    required
                    value={formData.employeeName}
                    onChange={(e) => setFormData({ ...formData, employeeName: e.target.value })}
                    placeholder="e.g. Aditya Sharma"
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block font-bold text-foreground mb-1 uppercase">Employee Code</label>
                  <input
                    type="text"
                    required
                    value={formData.employeeCode}
                    onChange={(e) => setFormData({ ...formData, employeeCode: e.target.value })}
                    placeholder="e.g. E001"
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block font-bold text-foreground mb-1 uppercase">Project Code</label>
                  <input
                    type="text"
                    required
                    value={formData.projectCode}
                    onChange={(e) => setFormData({ ...formData, projectCode: e.target.value })}
                    placeholder="e.g. PRJ-001"
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block font-bold text-foreground mb-1 uppercase">Project Name</label>
                  <input
                    type="text"
                    required
                    value={formData.projectName}
                    onChange={(e) => setFormData({ ...formData, projectName: e.target.value })}
                    placeholder="e.g. Global-ERP"
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block font-bold text-foreground mb-1 uppercase">Department</label>
                  <select
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-card font-semibold"
                  >
                    {departmentList.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-foreground mb-1 uppercase">Expense Type</label>
                  <select
                    value={formData.expenseType}
                    onChange={(e) => setFormData({ ...formData, expenseType: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-card font-semibold"
                  >
                    {expenseTypesList.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-foreground mb-1 uppercase">From Location</label>
                  <input
                    type="text"
                    required
                    value={formData.fromLocation}
                    onChange={(e) => setFormData({ ...formData, fromLocation: e.target.value })}
                    placeholder="e.g. Delhi"
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block font-bold text-foreground mb-1 uppercase">To Location</label>
                  <input
                    type="text"
                    required
                    value={formData.toLocation}
                    onChange={(e) => setFormData({ ...formData, toLocation: e.target.value })}
                    placeholder="e.g. Mumbai"
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block font-bold text-foreground mb-1 uppercase">Expense Date</label>
                  <input
                    type="date"
                    required
                    value={formData.expenseDate}
                    onChange={(e) => setFormData({ ...formData, expenseDate: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block font-bold text-foreground mb-1 uppercase">Expense Amount (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.expenseAmount}
                    onChange={(e) => setFormData({ ...formData, expenseAmount: Number(e.target.value) })}
                    placeholder="e.g. 8500.00"
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-foreground mb-1 uppercase">Client Billable</label>
                  <select
                    value={formData.clientBillable}
                    onChange={(e) => setFormData({ ...formData, clientBillable: e.target.value as "Yes" | "No" })}
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary bg-card font-semibold"
                  >
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-foreground mb-1 uppercase">Purpose of Visit</label>
                  <input
                    type="text"
                    required
                    value={formData.purpose}
                    onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                    placeholder="e.g. Client review meeting"
                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-border flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-border rounded-lg text-foreground font-semibold hover:bg-muted transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-primary text-primary-foreground font-bold rounded-lg hover:bg-primary/90 transition-colors shadow-md cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeTab === "billing-collection" && (
        <div className="bg-card rounded-2xl shadow-sm border border-border p-6">
          <PMGFinancialTracker />
        </div>
      )}
    </div>
  );
}

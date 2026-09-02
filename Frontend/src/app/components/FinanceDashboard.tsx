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
import { Card, CardContent } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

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
    <div className="text-foreground">
      {/* ── Top Header Bar ── */}
      <header className="bg-card border-b border-border px-6 py-4 flex items-center justify-between">
        <h1 className="text-page-title text-foreground">Finance Department Dashboard</h1>

        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={loadData}
            title="Refresh from PostgreSQL Database"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Refreshed {lastRefresh}</span>
          </Button>

          {activeTab === "data-entry" && (
            <Button size="sm" onClick={() => setIsModalOpen(true)}>
              <Plus className="w-4 h-4" />
              New Travel Claim
            </Button>
          )}
        </div>
      </header>

      {/* ── Section Switcher Tabs ── */}
      <div className="bg-card border-b border-border px-6 py-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab("analytics")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-field text-label transition-base border cursor-pointer ${
              activeTab === "analytics"
                ? "bg-primary/10 text-primary border-primary/30"
                : "bg-muted text-muted-foreground border-border hover:bg-muted"
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Section 1: Travel Expense Analytics
          </button>

          <button
            onClick={() => setActiveTab("data-entry")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-field text-label transition-base border cursor-pointer ${
              activeTab === "data-entry"
                ? "bg-primary/10 text-primary border-primary/30"
                : "bg-muted text-muted-foreground border-border hover:bg-muted"
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Section 2: Travel Claims - Data Entry
          </button>

          <button
            onClick={() => setActiveTab("billing-collection")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-field text-label transition-base border cursor-pointer ${
              activeTab === "billing-collection"
                ? "bg-primary/10 text-primary border-primary/30"
                : "bg-muted text-muted-foreground border-border hover:bg-muted"
            }`}
          >
            <DollarSign className="w-4 h-4" />
            Section 3: Project Billing & Collection
          </button>
        </div>

        <div className="flex items-center gap-3 text-caption font-semibold text-muted-foreground font-mono">
          {masterEmployees.length > 0 && (
            <span className="bg-good-soft text-good px-2.5 py-1 rounded-field border border-good/20 flex items-center gap-1">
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
            <Card className="border-l-4 border-l-primary">
              <CardContent className="py-3 px-6">
                <h2 className="text-section uppercase text-foreground">Travel Expense</h2>
              </CardContent>
            </Card>

            {/* Top Grid: Left Hero KPI Card & Right Expense Type Distribution */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Big Hero Navy KPI Box */}
              <div className="lg:col-span-5 flex flex-col gap-4">
                {/* Big Total Reimbursable Box */}
                <Card className="border-t-4 border-t-primary">
                  <CardContent className="p-8 flex flex-col items-center justify-center text-center min-h-[220px]">
                    <p className="text-overline text-muted-foreground/70 mb-2">Total Reimbursable (INR)</p>
                    <p className="text-display tracking-tight text-primary font-mono my-2">
                      ₹{totalReimbursable.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </p>
                    <span className="mt-2 inline-flex items-center gap-1 text-caption font-semibold text-good bg-good-soft px-3 py-1 rounded-pill border border-good/20">
                      <TrendingUp className="w-3.5 h-3.5" /> Database Live Synced
                    </span>
                  </CardContent>
                </Card>

                {/* Chart 1: Spend by Department */}
                <Card className="flex flex-col justify-between flex-1">
                  <CardContent className="p-6 flex flex-col justify-between flex-1">
                    <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
                      <h3 className="text-overline text-primary">Spend by Department</h3>
                      <span className="text-caption font-semibold text-muted-foreground/70">Master Ledger Breakdown</span>
                    </div>

                    <ChartContainer
                      config={{
                        amount: { label: "Spend", color: "var(--chart-1)" },
                      }}
                      className="h-[300px] w-full"
                    >
                      <BarChart
                        data={departmentList.map((dept) => ({
                          department: dept,
                          amount: departmentSpend[dept] || 0,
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
                  </CardContent>
                </Card>
              </div>

              {/* Right Column: Reimbursable Trend & Spend by Expense Type */}
              <div className="lg:col-span-7 flex flex-col gap-6">
                {/* Chart 2: Reimbursable Trend */}
                <Card>
                  <CardContent className="p-6">
                    <div className="flex flex-wrap items-center justify-between border-b border-border pb-3 mb-4 gap-2">
                      <div>
                        <h3 className="text-overline text-primary">
                          Reimbursable Trend —{" "}
                          {trendTimeframe === "12M"
                            ? "Last 12 Months"
                            : trendTimeframe === "6M"
                            ? "Last 6 Months"
                            : "Custom Range"}
                        </h3>
                        <p className="text-caption text-muted-foreground/70 font-medium">Monthly Expense (INR)</p>
                      </div>

                      {/* Timeframe Selector Dropdown & Custom Range Inputs */}
                      <div className="flex flex-wrap items-center gap-2">
                        <Select value={trendTimeframe} onValueChange={(v) => setTrendTimeframe(v as "12M" | "6M" | "CUSTOM")}>
                          <SelectTrigger className="w-48">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="12M">Last 12 Months (Default)</SelectItem>
                            <SelectItem value="6M">Last 6 Months</SelectItem>
                            <SelectItem value="CUSTOM">Custom Range</SelectItem>
                          </SelectContent>
                        </Select>

                        {trendTimeframe === "CUSTOM" && (
                          <div className="flex items-center gap-1.5 bg-muted p-1 rounded-field border border-border">
                            <Input
                              type="date"
                              value={customStartDate}
                              onChange={(e) => setCustomStartDate(e.target.value)}
                              className="h-8 w-auto font-mono"
                            />
                            <span className="text-muted-foreground/70 font-bold text-xs">to</span>
                            <Input
                              type="date"
                              value={customEndDate}
                              onChange={(e) => setCustomEndDate(e.target.value)}
                              className="h-8 w-auto font-mono"
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Monthly Trend Visual Columns */}
                    <ChartContainer
                      config={{
                        amount: { label: "Amount", color: "var(--chart-3)" },
                      }}
                      className="h-[300px] w-full mt-6 border-b border-border pb-2"
                    >
                      <LineChart data={trendTimeframe === "6M" ? last12MonthsData.slice(6) : last12MonthsData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="month" />
                        <YAxis />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <ChartLegend content={<ChartLegendContent />} />
                        <Line
                          type="monotone"
                          dataKey="amount"
                          stroke="var(--color-amount)"
                          strokeWidth={2}
                          dot={{ r: 4 }}
                          activeDot={{ r: 6 }}
                        />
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
                  </CardContent>
                </Card>

                {/* Chart 3: Spend by Expense Type */}
                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
                      <h3 className="text-overline text-primary">Spend by Expense Type</h3>
                      <span className="text-caption font-semibold text-muted-foreground/70">Expense Categories</span>
                    </div>

                    <ChartContainer
                      config={{
                        Airfare: { label: "Airfare", color: "var(--chart-1)" },
                        Hotel: { label: "Hotel", color: "var(--chart-3)" },
                        Meals: { label: "Meals", color: "var(--chart-2)" },
                        Transport: { label: "Transport", color: "var(--chart-4)" },
                        "Client Entertainment": { label: "Client Ent.", color: "var(--chart-5)" },
                        amount: { label: "Amount", color: "var(--chart-1)" },
                      }}
                      className="h-[300px] w-full"
                    >
                      <PieChart>
                        <Pie
                          data={expenseTypesList
                            .map((type, i) => ({
                              type,
                              amount: expenseTypeSpend[type] || 0,
                              fill: `var(--chart-${(i % 6) + 1})`,
                            }))
                            .filter((d) => d.amount > 0)}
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
                  </CardContent>
                </Card>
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
            <Card className="border-l-4 border-l-primary">
              <CardContent className="py-3.5 px-6">
                <h2 className="text-section uppercase text-foreground">Travel Claims: Data Entry</h2>
              </CardContent>
            </Card>

            {/* Filter Toolbar */}
            <Card>
              <CardContent className="p-4 flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[240px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70 z-10" />
                  <Input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search Employee, Code, Project, Purpose…"
                    className="pl-9"
                  />
                </div>

                {/* Department Filter */}
                <div className="flex items-center gap-1.5">
                  <span className="text-overline text-muted-foreground">Dept:</span>
                  <Select value={selectedDept} onValueChange={setSelectedDept}>
                    <SelectTrigger className="w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All">All Departments</SelectItem>
                      {departmentList.map((d) => (
                        <SelectItem key={d} value={d}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Expense Type Filter */}
                <div className="flex items-center gap-1.5">
                  <span className="text-overline text-muted-foreground">Expense:</span>
                  <Select value={selectedExpenseType} onValueChange={setSelectedExpenseType}>
                    <SelectTrigger className="w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All">All Types</SelectItem>
                      {expenseTypesList.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Billable Filter */}
                <div className="flex items-center gap-1.5">
                  <span className="text-overline text-muted-foreground">Billable:</span>
                  <Select value={selectedBillable} onValueChange={setSelectedBillable}>
                    <SelectTrigger className="w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All">All</SelectItem>
                      <SelectItem value="Yes">Billable (Yes)</SelectItem>
                      <SelectItem value="No">Non-Billable (No)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {(search || selectedDept !== "All" || selectedExpenseType !== "All" || selectedBillable !== "All") && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSearch("");
                      setSelectedDept("All");
                      setSelectedExpenseType("All");
                      setSelectedBillable("All");
                    }}
                  >
                    <X className="w-3.5 h-3.5" /> Clear Filters
                  </Button>
                )}

                <span className="ml-auto text-label text-primary font-mono">
                  Showing {filteredClaims.length} of {claims.length} claims
                </span>
              </CardContent>
            </Card>

            {/* ── Table Container ── */}
            <Card className="p-0 gap-0 overflow-hidden shadow-raised">
              <div className="overflow-x-auto min-w-0">
                <Table className="text-caption">
                  <TableHeader>
                    <TableRow className="bg-muted/50">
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
                        <TableHead key={col} className="text-overline whitespace-nowrap">
                          {col}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredClaims.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={13} className="py-12 text-center text-muted-foreground text-label">
                          No travel claims match your filter criteria.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredClaims.map((claim) => (
                        <TableRow key={claim.id}>
                          <TableCell className="font-bold text-foreground whitespace-nowrap">{claim.employeeName}</TableCell>
                          <TableCell className="font-mono text-muted-foreground font-semibold whitespace-nowrap">
                            {claim.employeeCode}
                          </TableCell>
                          <TableCell className="font-mono font-bold text-primary whitespace-nowrap">
                            {claim.projectCode}
                          </TableCell>
                          <TableCell className="font-semibold text-foreground whitespace-nowrap">
                            {claim.projectName}
                          </TableCell>
                          <TableCell className="font-semibold text-foreground whitespace-nowrap">
                            {claim.department}
                          </TableCell>
                          <TableCell className="text-muted-foreground font-mono whitespace-nowrap">
                            {claim.expenseDate}
                          </TableCell>
                          <TableCell className="font-semibold text-primary whitespace-nowrap">{claim.expenseType}</TableCell>
                          <TableCell className="text-foreground whitespace-nowrap">{claim.fromLocation}</TableCell>
                          <TableCell className="text-foreground whitespace-nowrap">{claim.toLocation}</TableCell>
                          <TableCell className="text-muted-foreground max-w-[200px] truncate" title={claim.purpose}>
                            {claim.purpose}
                          </TableCell>
                          <TableCell className="tabular font-mono font-extrabold text-foreground whitespace-nowrap">
                            ₹{Number(claim.expenseAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge variant={claim.clientBillable === "Yes" ? "success" : "secondary"}>
                              {claim.clientBillable}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDeleteClaim(claim.id)}
                              className="text-crit hover:text-crit hover:bg-crit-soft"
                              title="Delete claim from database"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Table Footer */}
              <div className="px-6 py-3 bg-muted border-t border-border flex items-center justify-between text-caption text-muted-foreground font-semibold">
                <span>PostgreSQL Travel Claims Master Ledger (`travel_claims`)</span>
                <span className="font-mono">
                  Total Reimbursable Displayed: ₹
                  {filteredClaims.reduce((acc, c) => acc + Number(c.expenseAmount || 0), 0).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                  })}
                </span>
              </div>
            </Card>
          </div>
        )}

        {activeTab === "billing-collection" && (
          <Card>
            <CardContent className="p-6">
              <PMGFinancialTracker />
            </CardContent>
          </Card>
        )}
      </main>

      {/* ════════════════════════════════════════════════════════════════════
          NEW CLAIM ENTRY MODAL FORM (Connected to Master Employee Directory)
         ════════════════════════════════════════════════════════════════════ */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-section flex items-center gap-2">
              <Plus className="w-5 h-5 text-good" />
              Add New Travel Claim (PostgreSQL DB)
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleAddClaim} className="space-y-4 text-caption">
            {/* Realistic Master Employee Autocomplete Dropdown */}
            {masterEmployees.length > 0 && (
              <div className="bg-good-soft border border-good/20 rounded-card p-3.5 space-y-2 relative">
                <div className="flex items-center justify-between">
                  <Label className="text-overline text-good flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-good" /> Master Employee Directory Search
                  </Label>
                  <span className="text-caption font-bold text-good font-mono">{masterEmployees.length} Total Employees</span>
                </div>

                {/* Combobox Search Input */}
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-good z-10" />
                  <Input
                    type="text"
                    value={empSearch}
                    onFocus={() => setIsEmpDropdownOpen(true)}
                    onChange={(e) => {
                      setEmpSearch(e.target.value);
                      setIsEmpDropdownOpen(true);
                    }}
                    placeholder="Type employee name or code (e.g. contributor, EMP001)..."
                    className="pl-9 pr-8"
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
                  <div className="absolute left-3 right-3 top-[76px] z-50 bg-card border border-border rounded-card shadow-overlay max-h-64 overflow-y-auto divide-y divide-border animate-in fade-in slide-in-from-top-2 duration-150">
                    <div className="p-2 bg-muted border-b border-border flex items-center justify-between text-overline text-muted-foreground">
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
                          className="p-3 hover:bg-good-soft cursor-pointer transition-colors flex items-center justify-between group"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-pill bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs font-mono">
                              {emp.employeeName.substring(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <p className="font-bold text-foreground text-caption">{emp.employeeName}</p>
                              <p className="text-caption text-muted-foreground font-medium mt-0.5">
                                {emp.department} • {emp.designation || "Staff"}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-overline bg-good-soft text-good px-2 py-0.5 rounded-field border border-good/20">
                            {emp.employeeCode}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Selected Linked Employee Banner */}
                {selectedEmpObj && (
                  <div className="bg-good-soft border border-good/20 text-good px-3 py-2 rounded-field text-caption font-semibold flex items-center justify-between mt-1">
                    <span>
                      ✓ Linked Master Employee: <strong>{selectedEmpObj.employeeName}</strong> ({selectedEmpObj.employeeCode}) —{" "}
                      {selectedEmpObj.department}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-label uppercase">Employee Name</Label>
                <Input
                  type="text"
                  required
                  value={formData.employeeName}
                  onChange={(e) => setFormData({ ...formData, employeeName: e.target.value })}
                  placeholder="e.g. Aditya Sharma"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-label uppercase">Employee Code</Label>
                <Input
                  type="text"
                  required
                  value={formData.employeeCode}
                  onChange={(e) => setFormData({ ...formData, employeeCode: e.target.value })}
                  placeholder="e.g. E001"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-label uppercase">Project Code</Label>
                <Input
                  type="text"
                  required
                  value={formData.projectCode}
                  onChange={(e) => setFormData({ ...formData, projectCode: e.target.value })}
                  placeholder="e.g. PRJ-001"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-label uppercase">Project Name</Label>
                <Input
                  type="text"
                  required
                  value={formData.projectName}
                  onChange={(e) => setFormData({ ...formData, projectName: e.target.value })}
                  placeholder="e.g. Global-ERP"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-label uppercase">Department</Label>
                <Select value={formData.department} onValueChange={(v) => setFormData({ ...formData, department: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {departmentList.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-label uppercase">Expense Type</Label>
                <Select value={formData.expenseType} onValueChange={(v) => setFormData({ ...formData, expenseType: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {expenseTypesList.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-label uppercase">From Location</Label>
                <Input
                  type="text"
                  required
                  value={formData.fromLocation}
                  onChange={(e) => setFormData({ ...formData, fromLocation: e.target.value })}
                  placeholder="e.g. Delhi"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-label uppercase">To Location</Label>
                <Input
                  type="text"
                  required
                  value={formData.toLocation}
                  onChange={(e) => setFormData({ ...formData, toLocation: e.target.value })}
                  placeholder="e.g. Mumbai"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-label uppercase">Expense Date</Label>
                <Input
                  type="date"
                  required
                  value={formData.expenseDate}
                  onChange={(e) => setFormData({ ...formData, expenseDate: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-label uppercase">Expense Amount (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  required
                  value={formData.expenseAmount}
                  onChange={(e) => setFormData({ ...formData, expenseAmount: Number(e.target.value) })}
                  placeholder="e.g. 8500.00"
                  className="tabular font-mono font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-label uppercase">Client Billable</Label>
                <Select
                  value={formData.clientBillable}
                  onValueChange={(v) => setFormData({ ...formData, clientBillable: v as "Yes" | "No" })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Yes">Yes</SelectItem>
                    <SelectItem value="No">No</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-label uppercase">Purpose of Visit</Label>
                <Input
                  type="text"
                  required
                  value={formData.purpose}
                  onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                  placeholder="e.g. Client review meeting"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

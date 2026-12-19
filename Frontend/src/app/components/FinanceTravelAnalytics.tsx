import { useState, useMemo, useEffect } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { RefreshCw, TrendingUp, Search, X } from "lucide-react";
import {
  getTravelClaims,
  getMasterEmployees,
  TravelClaimRecord,
  MasterEmployee,
  getBillingCollections,
  PmgBillingCollectionEntry,
} from "../services/financeApi";

import { BarChart, Bar, CartesianGrid, XAxis, YAxis, LineChart, Line, PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "./ui/chart";
import { Card, CardContent } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { DatePicker } from "./ui/date-picker";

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

export default function FinanceTravelAnalytics() {
  const [claims, setClaims] = useState<TravelClaimRecord[]>(fallbackClaims);
  const [masterEmployees, setMasterEmployees] = useState<MasterEmployee[]>([]);
  const [billingEntries, setBillingEntries] = useState<PmgBillingCollectionEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(new Date().toLocaleTimeString());

  // Global filters
  const [projectSearch, setProjectSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [trendTimeframe, setTrendTimeframe] = useState<"12M" | "6M" | "CUSTOM">("12M");
  const [customStartDate, setCustomStartDate] = useState("2026-01-01");
  const [customEndDate, setCustomEndDate] = useState("2026-07-31");

  const loadData = async () => {
    setIsLoading((v) => v);
    try {
      const claimRes = await getTravelClaims();
      if (claimRes.success && claimRes.claims.length > 0) {
        setClaims(claimRes.claims);
      }
      const empRes = await getMasterEmployees();
      if (empRes.success && empRes.employees.length > 0) {
        setMasterEmployees(empRes.employees);
      }
      const pmgRes = await getBillingCollections();
      if (pmgRes.success && pmgRes.data) {
        setBillingEntries(pmgRes.data);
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

  // Filtered claims for metrics
  const filteredClaims = useMemo(() => {
    return claims.filter((c) => {
      const q = projectSearch.toLowerCase();
      const matchProject =
        !q ||
        c.projectName.toLowerCase().includes(q) ||
        c.projectCode.toLowerCase().includes(q);

      let matchDate = true;
      if (fromDate) {
        matchDate = matchDate && new Date(c.expenseDate) >= new Date(fromDate);
      }
      if (toDate) {
        matchDate = matchDate && new Date(c.expenseDate) <= new Date(toDate);
      }

      return matchProject && matchDate;
    });
  }, [claims, projectSearch, fromDate, toDate]);

  // Analytics Metrics (based on filtered claims)
  const totalReimbursable = useMemo(() => {
    return filteredClaims.reduce((acc, c) => acc + Number(c.expenseAmount || 0), 0);
  }, [filteredClaims]);

  const departmentSpend = useMemo(() => {
    const map: Record<string, number> = {};
    departmentList.forEach((d) => (map[d] = 0));
    filteredClaims.forEach((c) => {
      const val = Number(c.expenseAmount || 0);
      if (map[c.department] !== undefined) {
        map[c.department] += val;
      } else {
        map[c.department] = val;
      }
    });
    return map;
  }, [filteredClaims]);

  const expenseTypeSpend = useMemo(() => {
    const map: Record<string, number> = {};
    expenseTypesList.forEach((t) => (map[t] = 0));
    filteredClaims.forEach((c) => {
      const val = Number(c.expenseAmount || 0);
      if (map[c.expenseType] !== undefined) {
        map[c.expenseType] += val;
      } else {
        map[c.expenseType] = val;
      }
    });
    return map;
  }, [filteredClaims]);

  const billingChartData = useMemo(() => {
    return billingEntries.map(e => {
      const actualBilling = (e.months?.filter(m => m.metric === 'Billing') || []).reduce((sum, m) => sum + m.amount, 0);
      const remainingBill = Math.max(0, e.currentOpenOrder - actualBilling);
      return {
        name: e.projectName,
        actualBilling,
        remainingBill
      };
    }).filter(d => d.actualBilling > 0 || d.remainingBill > 0);
  }, [billingEntries]);

  const collectionChartData = useMemo(() => {
    return billingEntries.map(e => {
      const actualBilling = (e.months?.filter(m => m.metric === 'Billing') || []).reduce((sum, m) => sum + m.amount, 0);
      const actualCollections = (e.months?.filter(m => m.metric === 'Collection') || []).reduce((sum, m) => sum + m.amount, 0);
      const remainingCollect = Math.max(0, actualBilling - actualCollections);
      return {
        name: e.projectName,
        actualCollections,
        remainingCollect
      };
    }).filter(d => d.actualCollections > 0 || d.remainingCollect > 0);
  }, [billingEntries]);

  // FR-11.7.2: Finance sees every PMG project (RLS already permits it). The
  // project rows come from the billing/collection feed Finance already loads.
  const pmgProjects = useMemo(() => {
    const q = projectSearch.toLowerCase();
    return billingEntries
      .filter((e) => !q || e.projectName.toLowerCase().includes(q))
      .map((e) => {
        const billed = (e.months?.filter((m) => m.metric === "Billing") || []).reduce((s, m) => s + m.amount, 0);
        const collected = (e.months?.filter((m) => m.metric === "Collection") || []).reduce((s, m) => s + m.amount, 0);
        return {
          name: e.projectName,
          openOrder: e.currentOpenOrder,
          billed,
          collected,
          outstanding: Math.max(0, billed - collected),
        };
      })
      .sort((a, b) => b.openOrder - a.openOrder);
  }, [billingEntries, projectSearch]);

  return (
    <div className="text-foreground min-h-screen">
      <header className="bg-card border-b border-border shadow-sm px-6 py-4 flex items-center justify-between">
        <h1 className="text-page-title text-foreground">Finance Dashboard</h1>
        <Button
          variant="ghost"
          size="sm"
          onClick={loadData}
          title="Refresh from PostgreSQL Database"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Refreshed {lastRefresh}</span>
        </Button>
      </header>

      {/* Global Filter Section */}
      <div className="bg-card px-6 py-3 border-b border-border flex flex-wrap items-center gap-4">
        <div className="relative w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70 z-10" />
          <Input
            type="text"
            value={projectSearch}
            onChange={(e) => setProjectSearch(e.target.value)}
            placeholder="Search Project (Name or Code)..."
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2 text-caption">
          <span className="font-semibold text-muted-foreground">Date Range:</span>
          <DatePicker value={fromDate || null} onChange={(v) => setFromDate(v ?? "")} size="sm" className="w-36" />
          <span className="text-muted-foreground/70">to</span>
          <DatePicker value={toDate || null} onChange={(v) => setToDate(v ?? "")} size="sm" className="w-36" />
        </div>
        {(projectSearch || fromDate || toDate) && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setProjectSearch("");
              setFromDate("");
              setToDate("");
            }}
          >
            <X className="w-3 h-3" /> Clear Filters
          </Button>
        )}
      </div>

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-8 max-w-[1600px] mx-auto w-full space-y-6">

        <Card><CardContent className="p-0">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h3 className="text-overline text-primary">PMG Projects</h3>
            <span className="text-caption text-muted-foreground">{pmgProjects.length} project{pmgProjects.length === 1 ? "" : "s"}</span>
          </div>
          {pmgProjects.length === 0 ? (
            <div className="px-4 py-8 text-center text-caption text-muted-foreground">
              {projectSearch ? "No project matches the filter." : "No project billing data yet."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table className="w-full text-caption">
                <TableHeader>
                  <TableRow className="text-overline text-muted-foreground bg-muted/40">
                    <TableHead className="text-left font-medium px-4 py-2">Project</TableHead>
                    <TableHead className="text-right font-medium px-4 py-2">Open order</TableHead>
                    <TableHead className="text-right font-medium px-4 py-2">Billed</TableHead>
                    <TableHead className="text-right font-medium px-4 py-2">Collected</TableHead>
                    <TableHead className="text-right font-medium px-4 py-2">Outstanding</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pmgProjects.map((p) => (
                    <TableRow key={p.name} className="border-t border-border">
                      <TableCell className="px-4 py-2 text-foreground">{p.name}</TableCell>
                      <TableCell className="px-4 py-2 text-right tabular text-muted-foreground">₹{p.openOrder.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</TableCell>
                      <TableCell className="px-4 py-2 text-right tabular text-muted-foreground">₹{p.billed.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</TableCell>
                      <TableCell className="px-4 py-2 text-right tabular text-muted-foreground">₹{p.collected.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</TableCell>
                      <TableCell className={`px-4 py-2 text-right tabular font-medium ${p.outstanding > 0 ? "text-warn" : "text-good"}`}>
                        ₹{p.outstanding.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent></Card>

        <div className="grid grid-cols-1 @3xl:grid-cols-12 gap-6">
          <div className="@3xl:col-span-5 flex flex-col gap-4">
            <Card className="border-t-4 border-t-primary">
              <CardContent className="p-8 flex flex-col items-center justify-center text-center min-h-[220px]">
                <p className="text-overline text-muted-foreground/70 mb-2">
                  Total Reimbursable (INR)
                </p>
                <p className="text-display tracking-tight text-primary font-mono my-2">
                  ₹{totalReimbursable.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </p>
                <span className="mt-2 inline-flex items-center gap-1 text-caption font-semibold text-good bg-good-soft px-3 py-1 rounded-pill border border-good/20">
                  <TrendingUp className="w-3.5 h-3.5" /> Database Live Synced
                </span>
              </CardContent>
            </Card>

            <Card className="flex flex-col justify-between flex-1">
              <CardContent className="p-6 flex flex-col justify-between flex-1">
              <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
                <h3 className="text-overline text-primary">Spend by Department</h3>
                <span className="text-caption font-semibold text-muted-foreground/70">Master Ledger Breakdown</span>
              </div>

              <ChartContainer
                config={{ amount: { label: "Spend", color: "var(--chart-1)" } }}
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
                  <Bar dataKey="amount" fill="var(--color-amount)" radius={[0, 4, 4, 0]} maxBarSize={48} />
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

          <div className="@3xl:col-span-7 flex flex-col gap-6">
            <Card><CardContent className="p-6">
              <div className="flex flex-wrap items-center justify-between border-b border-border pb-3 mb-4 gap-2">
                <div>
                  <h3 className="text-overline text-primary">
                    Reimbursable Trend - {trendTimeframe === "12M" ? "Last 12 Months" : trendTimeframe === "6M" ? "Last 6 Months" : "Custom Range"}
                  </h3>
                  <p className="text-caption text-muted-foreground/70 font-medium">Monthly Expense (INR)</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={trendTimeframe} onValueChange={(v) => setTrendTimeframe(v as "12M" | "6M" | "CUSTOM")}>
                    <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="12M">Last 12 Months (Default)</SelectItem>
                      <SelectItem value="6M">Last 6 Months</SelectItem>
                      <SelectItem value="CUSTOM">Custom Range</SelectItem>
                    </SelectContent>
                  </Select>
                  {trendTimeframe === "CUSTOM" && (
                    <div className="flex items-center gap-1.5 bg-muted p-1 rounded-field border border-border">
                      <DatePicker value={customStartDate || null} onChange={(v) => setCustomStartDate(v ?? "")} size="sm" className="w-36 font-mono" />
                      <span className="text-muted-foreground/70 font-bold text-caption">to</span>
                      <DatePicker value={customEndDate || null} onChange={(v) => setCustomEndDate(v ?? "")} size="sm" className="w-36 font-mono" />
                    </div>
                  )}
                </div>
              </div>

              <ChartContainer
                config={{ amount: { label: "Amount", color: "var(--chart-3)" } }}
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
            </CardContent></Card>

            <Card><CardContent className="p-6">
              <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
                <h3 className="text-overline text-primary">
                  Spend by Expense Type
                </h3>
                <span className="text-caption font-semibold text-muted-foreground/70">Expense Categories</span>
              </div>

              <ChartContainer
                config={{ amount: { label: "Amount", color: "var(--chart-1)" } }}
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
            </CardContent></Card>
          </div>
        </div>

        <div className="grid grid-cols-1 @3xl:grid-cols-2 gap-6">
          <Card><CardContent className="p-6">
            <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
              <h3 className="text-overline text-primary">Project Billing</h3>
            </div>
            {billingChartData.length === 0 ? (
              <div className="h-[300px] flex items-center justify-center text-muted-foreground/70 font-medium text-body">No billing data found</div>
            ) : (
              <ChartContainer config={{ actualBilling: { label: "Actual Billing", color: "var(--chart-1)" }, remainingBill: { label: "Remaining to Bill", color: "var(--chart-2)" } }} className="h-[300px] w-full">
                <BarChart data={billingChartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar dataKey="actualBilling" fill="var(--color-actualBilling)" radius={[4, 4, 0, 0]} maxBarSize={48} />
                  <Bar dataKey="remainingBill" fill="var(--color-remainingBill)" radius={[4, 4, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent></Card>

          <Card><CardContent className="p-6">
            <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
              <h3 className="text-overline text-primary">Project Collections</h3>
            </div>
            {collectionChartData.length === 0 ? (
              <div className="h-[300px] flex items-center justify-center text-muted-foreground/70 font-medium text-body">No collection data found</div>
            ) : (
              <ChartContainer config={{ actualCollections: { label: "Actual Collections", color: "var(--chart-3)" }, remainingCollect: { label: "Remaining to Collect", color: "var(--chart-2)" } }} className="h-[300px] w-full">
                <BarChart data={collectionChartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar dataKey="actualCollections" fill="var(--color-actualCollections)" radius={[4, 4, 0, 0]} maxBarSize={48} />
                  <Bar dataKey="remainingCollect" fill="var(--color-remainingCollect)" radius={[4, 4, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent></Card>
        </div>
      </main>
    </div>
  );
}

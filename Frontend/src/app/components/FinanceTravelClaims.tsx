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
import { Card, CardContent } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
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

  // Filter-responsive numbers, recomputed with the same memo as the table
  // (a linear pass over a few hundred rows, well under 300 ms). FR-11.7.4.
  const analytics = useMemo(() => {
    let total = 0, billable = 0, nonBillable = 0;
    const byProject: Record<string, number> = {};
    for (const c of filteredClaims) {
      const amt = Number(c.expenseAmount || 0);
      total += amt;
      if (c.clientBillable === "Yes") billable += amt; else nonBillable += amt;
      const key = c.projectName || c.projectCode || "Unassigned";
      byProject[key] = (byProject[key] ?? 0) + amt;
    }
    const top = Object.entries(byProject).sort((a, b) => b[1] - a[1])[0] ?? null;
    return { count: filteredClaims.length, total, billable, nonBillable, top };
  }, [filteredClaims]);

  const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

  return (
    <div className="text-foreground min-h-full flex flex-col">
      <header className="bg-card border-b border-border px-6 py-4 flex items-center justify-between">
        <h1 className="text-page-title text-foreground">Travel Claims Data Entry</h1>
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={loadData} title="Refresh from PostgreSQL Database">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Refreshed {lastRefresh}</span>
          </Button>
          <Button size="sm" onClick={() => setIsModalOpen(true)}>
            <Plus className="w-4 h-4" />
            New Travel Claim
          </Button>
        </div>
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
        <Card>
          <CardContent className="p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70 z-10" />
              <Input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Employee, Code, Project, Purpose..."
                className="pl-9"
              />
            </div>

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
                <X className="w-3.5 h-3.5" /> Clear Details
              </Button>
            )}

            <span className="ml-auto text-label text-primary font-mono">
              Showing {filteredClaims.length} of {claims.length} claims
            </span>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 @3xl:grid-cols-5 gap-3">
          {[
            { n: "01", label: "Claims", value: String(analytics.count) },
            { n: "02", label: "Total value", value: inr(analytics.total) },
            { n: "03", label: "Billable", value: inr(analytics.billable) },
            { n: "04", label: "Non-billable", value: inr(analytics.nonBillable) },
            { n: "05", label: "Top project", value: analytics.top ? analytics.top[0] : "-", sub: analytics.top ? inr(analytics.top[1]) : undefined },
          ].map((s) => (
            <div key={s.n} className="rounded-card border border-border bg-card px-4 py-3">
              <div className="text-overline text-muted-foreground/60">{s.n}</div>
              <div className="text-section text-foreground truncate mt-0.5" title={s.value}>{s.value}</div>
              <div className="text-caption text-muted-foreground">{s.label}{s.sub ? ` · ${s.sub}` : ""}</div>
            </div>
          ))}
        </div>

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
                      <TableCell className="font-semibold text-foreground whitespace-nowrap">{claim.projectName}</TableCell>
                      <TableCell className="font-semibold text-foreground whitespace-nowrap">{claim.department}</TableCell>
                      <TableCell className="text-muted-foreground font-mono whitespace-nowrap">{claim.expenseDate}</TableCell>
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
      </main>

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-section flex items-center gap-2">
              <Plus className="w-5 h-5 text-good" />
              Add New Travel Claim (PostgreSQL DB)
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleAddClaim} className="space-y-4 text-caption">
            {masterEmployees.length > 0 && (
              <div className="bg-good-soft border border-good/20 rounded-card p-3.5 space-y-2 relative">
                <div className="flex items-center justify-between">
                  <Label className="text-overline text-good flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-good" /> Master Employee Directory Search
                  </Label>
                  <span className="text-caption font-bold text-good font-mono">{masterEmployees.length} Total Employees</span>
                </div>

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
                            <div className="w-8 h-8 rounded-pill bg-primary text-primary-foreground flex items-center justify-center font-bold text-caption font-mono">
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

                {selectedEmpObj && (
                  <div className="bg-good-soft border border-good/20 text-good px-3 py-2 rounded-field text-caption font-semibold flex items-center justify-between mt-1">
                    <span>
                      ✓ Linked Master Employee: <strong>{selectedEmpObj.employeeName}</strong> ({selectedEmpObj.employeeCode}) -{" "}
                      {selectedEmpObj.department}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 @md:grid-cols-2 gap-4">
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
                <DatePicker
                  value={formData.expenseDate || null}
                  onChange={(v) => setFormData({ ...formData, expenseDate: v ?? "" })}
                  className="w-full"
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

            <DialogFooter className="gap-2 @md:gap-2">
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

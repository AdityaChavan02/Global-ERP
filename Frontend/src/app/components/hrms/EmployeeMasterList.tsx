import { useOfficeShift } from "../../hooks/useOfficeShift";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Download, Wallet, Edit } from "lucide-react";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Card, CardContent } from "../ui/card";
import { DataTable, type DataTableColumn } from "../ui/data-table";
import type { RowAction } from "../ui/row-actions";
import PageContainer from "../shell/PageContainer";
import { EmployeeProfileDrawer } from "../hr/EmployeeProfileDrawer";
import { hrmsApi, HrmsEmployee } from "../../services/hrmsApi";
import { deleteEmployee, updateEmployee, type EmployeeData } from "../../services/adminApi";

const STATUS_VARIANT: Record<string, "success" | "warning" | "secondary"> = {
  ACTIVE: "success",
  ON_LEAVE: "warning",
  EXITED: "secondary",
};

const STATUS_OPTS = [
  { value: "ACTIVE", label: "Active" },
  { value: "ON_LEAVE", label: "On leave" },
  { value: "EXITED", label: "Exited" },
];
const EMP_TYPE_OPTS = [
  { value: "PERMANENT", label: "Permanent" },
  { value: "PROBATION", label: "Probation" },
  { value: "INTERN", label: "Intern" },
  { value: "APPRENTICE", label: "Apprentice" },
  { value: "CONTRACT", label: "Contract" },
];
const EMPLOYEE_CLASS_OPTS = [
  { value: "OFFICE_STAFF", label: "Office Staff" },
  { value: "OPERATOR", label: "Operator (2 Shifts: 08:00-20:00 / 20:00-08:00)" },
  { value: "HOUSEKEEPING", label: "Housekeeping (08:00 - 16:00)" },
  { value: "CUSTOM", label: "Custom (times set in the employee edit screen)" },
];

export default function EmployeeMasterList() {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState<HrmsEmployee[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [openEmpNo, setOpenEmpNo] = useState<string | null>(null);

  const directory = useMemo(
    () => Object.fromEntries(employees.map((e) => [e.EMPNO, e.name])),
    [employees],
  );
  const deptOptions = useMemo(
    () => [...new Set(employees.map((e) => e.department).filter(Boolean))].sort().map((d) => ({ value: d as string, label: d as string })),
    [employees],
  );
  const managerOptions = useMemo(
    () => employees.map((e) => ({ value: e.EMPNO, label: `${e.name} (${e.EMPNO})` })),
    [employees],
  );

  useEffect(() => {
    const timeout = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await hrmsApi.listEmployees({ search: search || undefined, limit: 50 });
        setEmployees(res.data ?? []);
        setTotal(res.total ?? 0);
      } catch (e: any) {
        setError(e?.message ?? "Failed to load employees.");
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timeout);
  }, [search, refreshKey]);

  const handleDelete = async (empNo: string) => {
    if (window.confirm("Are you sure you want to delete this employee?")) {
      try {
        await deleteEmployee(empNo);
        alert("Employee deleted successfully");
        setRefreshKey((prev) => prev + 1);
      } catch (e: any) {
        alert(e.message || "Failed to delete employee");
      }
    }
  };

  // updateEmployee already writes an AuditLog row (previous -> new value) in
  // employeeController.updateEmployee, so a committed inline edit is audited
  // for free (F0.5 will widen that schema; this endpoint needs no change).
  const handleCellCommit = async (row: HrmsEmployee, columnKey: string, value: unknown) => {
    await updateEmployee(row.EMPNO, { [columnKey]: value } as Partial<EmployeeData>);
    setEmployees((prev) => prev.map((e) => (e.EMPNO === row.EMPNO ? { ...e, [columnKey]: value } : e)));
  };

const shift = useOfficeShift();  const classOpts = EMPLOYEE_CLASS_OPTS.map((o) => (o.value === "OFFICE_STAFF" ? { ...o, label: `Office Staff (${shift.start} - ${shift.end})` } : o));
  const columns: DataTableColumn<HrmsEmployee>[] = [
    {
      key: "EMPNO",
      header: "EMPNO",
      cellClassName: "font-mono text-caption text-muted-foreground",
    },
    { key: "name", header: "Name", cellClassName: "font-medium text-foreground" },
    {
      key: "designation",
      header: "Designation",
      cellClassName: "text-muted-foreground",
      editable: { type: "text", placeholder: "Designation" },
    },
    {
      key: "department",
      header: "Department",
      cellClassName: "text-muted-foreground",
      editable: { type: "combobox", options: deptOptions, allowCreate: true },
    },
    {
      key: "reportingManagerId",
      header: "Reporting Manager",
      cellClassName: "text-muted-foreground",
      render: (emp) => (emp.reportingManagerId ? (directory[emp.reportingManagerId] ?? emp.reportingManagerId) : <span className="text-muted-foreground/50">-</span>),
      editable: { type: "combobox", options: managerOptions },
    },
    {
      key: "employmentType",
      header: "Employment Type",
      cellClassName: "text-muted-foreground",
      editable: { type: "combobox", options: EMP_TYPE_OPTS },
    },
    {
      key: "employeeClass",
      header: "Shift Category / Class",
      cellClassName: "text-caption",
      render: (emp) => {
        const cls = emp.employeeClass || "OFFICE_STAFF";
        if (cls === "OPERATOR") {
          return <Badge variant="outline" className="border-amber-400 text-amber-700 bg-amber-50">Operator (8am-8pm / 8pm-8am)</Badge>;
        }
        if (cls === "HOUSEKEEPING") {
          return <Badge variant="outline" className="border-purple-400 text-purple-700 bg-purple-50">Housekeeping (8am-4pm)</Badge>;
        }
        if (cls === "CUSTOM") {
          return <Badge variant="outline" className="border-teal-400 text-teal-700 bg-teal-50">Custom ({(emp as any).customShiftStart ?? "?"}-{(emp as any).customShiftEnd ?? "?"})</Badge>;
        }
        return <Badge variant="outline" className="border-blue-400 text-blue-700 bg-blue-50">Office Staff ({shift.start}-{shift.end})</Badge>;
      },
      editable: { type: "combobox", options: classOpts },
    },
    {
      key: "status",
      header: "Status",
      render: (emp) => (
        <Badge variant={STATUS_VARIANT[emp.status || "ACTIVE"] ?? "secondary"}>{emp.status || "ACTIVE"}</Badge>
      ),
      editable: { type: "combobox", options: STATUS_OPTS },
    },
    {
      key: "dateOfJoining",
      header: "Date of Joining",
      cellClassName: "text-muted-foreground",
      render: (emp) => (emp.dateOfJoining ? new Date(emp.dateOfJoining).toLocaleDateString() : <span className="text-muted-foreground">-</span>),
    },
  ];

  const getRowActions = (emp: HrmsEmployee): RowAction[] => [
    {
      kind: "custom",
      icon: Wallet,
      label: "Salary",
      onClick: () => navigate(`/hrms/employees/${encodeURIComponent(emp.EMPNO)}/salary`),
    },
    {
      kind: "custom",
      write: true,
      icon: Edit,
      label: "Edit",
      onClick: () => navigate(`/hrms/employees/${encodeURIComponent(emp.EMPNO)}/edit`),
    },
    { kind: "delete", label: "Delete", onClick: () => handleDelete(emp.EMPNO) },
  ];

  return (
    <PageContainer title="Employee Master">
      <Card className="border-border">
        <CardContent className="pt-6">
          <div className="flex flex-col gap-4 @md:flex-row @md:items-center @md:justify-between mb-4">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name, EMPNO, or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <a
              href="/api/employees/export.csv"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary text-primary-foreground text-label font-medium rounded-field shadow-raised hover:opacity-90 transition-opacity"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </a>
          </div>

          {error && (
            <div className="text-caption text-crit bg-crit-soft border border-crit/20 rounded-field px-4 py-3 mb-4">
              {error}
            </div>
          )}

          <DataTable
            columns={columns}
            rows={employees}
            rowKey={(emp) => emp.EMPNO}
            loading={loading}
            emptyMessage="No employees found."
            onCellCommit={handleCellCommit}
            onRowClick={(emp) => setOpenEmpNo(emp.EMPNO)}
            getRowActions={getRowActions}
          />

          {!loading && (
            <div className="text-caption text-muted-foreground mt-4">
              Showing {employees.length} of {total} employee{total === 1 ? "" : "s"}
            </div>
          )}
        </CardContent>
      </Card>
      <EmployeeProfileDrawer empNo={openEmpNo} onClose={() => setOpenEmpNo(null)} directory={directory} />
    </PageContainer>
  );
}

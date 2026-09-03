import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Download, Wallet, Edit, Trash2 } from "lucide-react";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Card, CardContent } from "../ui/card";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "../ui/table";
import PageContainer from "../shell/PageContainer";
import { hrmsApi, HrmsEmployee } from "../../services/hrmsApi";
import { deleteEmployee } from "../../services/adminApi";

const STATUS_VARIANT: Record<string, "success" | "warning" | "secondary"> = {
  ACTIVE: "success",
  ON_LEAVE: "warning",
  EXITED: "secondary",
};

export default function EmployeeMasterList() {
  const [employees, setEmployees] = useState<HrmsEmployee[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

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
        setRefreshKey(prev => prev + 1);
      } catch (e: any) {
        alert(e.message || "Failed to delete employee");
      }
    }
  };

  return (
    <PageContainer title="Employee Master">
      <Card className="border-border">
        <CardContent className="pt-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-4">
            <div className="relative w-full sm:w-80">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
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
              <Download size={14} />
              Export CSV
            </a>
          </div>

          {error && (
            <div className="text-caption text-crit bg-crit-soft border border-crit/20 rounded-field px-4 py-3 mb-4">
              {error}
            </div>
          )}

          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>EMPNO</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Designation</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Employment Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date of Joining</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                      Loading...
                    </TableCell>
                  </TableRow>
                )}
                {!loading && employees.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                      No employees found.
                    </TableCell>
                  </TableRow>
                )}
                {!loading &&
                  employees.map((emp) => (
                    <TableRow key={emp.EMPNO} className="hover:bg-muted">
                      <TableCell className="font-mono text-caption text-muted-foreground">{emp.EMPNO}</TableCell>
                      <TableCell className="font-medium text-foreground">{emp.name}</TableCell>
                      <TableCell className="text-muted-foreground">{emp.designation || "-"}</TableCell>
                      <TableCell className="text-muted-foreground">{emp.department || "-"}</TableCell>
                      <TableCell className="text-muted-foreground">{emp.employmentType || "-"}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[emp.status || "ACTIVE"] ?? "secondary"}>
                          {emp.status || "ACTIVE"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {emp.dateOfJoining ? new Date(emp.dateOfJoining).toLocaleDateString() : "-"}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-4">
                          <Link
                            to={`/hrms/employees/${encodeURIComponent(emp.EMPNO)}/salary`}
                            className="inline-flex items-center gap-1 text-caption text-primary hover:underline font-medium"
                          >
                            <Wallet size={12} /> Salary
                          </Link>
                          <Link
                            to={`/hrms/employees/${encodeURIComponent(emp.EMPNO)}/edit`}
                            className="inline-flex items-center gap-1 text-caption text-primary hover:underline font-medium"
                          >
                            <Edit size={12} /> Edit
                          </Link>
                          <button
                            onClick={() => handleDelete(emp.EMPNO)}
                            className="inline-flex items-center gap-1 text-caption text-crit hover:underline font-medium"
                          >
                            <Trash2 size={12} /> Delete
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>

          {!loading && (
            <div className="text-caption text-muted-foreground mt-4">
              Showing {employees.length} of {total} employee{total === 1 ? "" : "s"}
            </div>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}

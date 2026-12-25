import { useEffect, useMemo, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Hint } from "../ui/hint";

interface Deliverable {
  id: string;
  srNo: number;
  drawingNo: string;
  description: string;
  department: string;
  projectId: string;
  projectName: string;
  deadline: string | null;
  status: string;
  sectionGroup: string | null;
  revision: string | null;
}

const STATUS_VARIANT: Record<string, "secondary" | "warning" | "success" | "destructive"> = {
  Pending: "secondary",
  "In Progress": "warning",
  Submitted: "warning",
  Approved: "success",
  Completed: "success",
  Overdue: "destructive",
  Rejected: "destructive",
};

export default function PmgMasterDeliverables() {
  const [rows, setRows] = useState<Deliverable[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [project, setProject] = useState("ALL");
  const [dept, setDept] = useState("ALL");
  const [status, setStatus] = useState("ALL");

  useEffect(() => {
    let alive = true;
    fetch("/api/pmg/deliverables", { credentials: "same-origin" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        if (d.success && Array.isArray(d.deliverables)) { setRows(d.deliverables); setError(null); }
        else setError(d.error || "Could not load deliverables.");
      })
      .catch(() => { if (alive) setError("Could not reach the server."); });
    return () => { alive = false; };
  }, []);

  const refresh = () => {
    setRefreshing(true);
    fetch("/api/pmg/deliverables", { credentials: "same-origin" })
      .then((r) => r.json())
      .then((d) => { if (d.success) { setRows(d.deliverables); setError(null); } })
      .catch(() => setError("Could not reach the server."))
      .finally(() => setRefreshing(false));
  };

  const projects = useMemo(() => {
    const m = new Map<string, string>();
    (rows ?? []).forEach((r) => m.set(r.projectId, r.projectName));
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);

  const depts = useMemo(
    () => [...new Set((rows ?? []).map((r) => r.department))].filter(Boolean).sort(),
    [rows],
  );
  const statuses = useMemo(
    () => [...new Set((rows ?? []).map((r) => r.status))].filter(Boolean).sort(),
    [rows],
  );

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? [])
      .filter((r) => project === "ALL" || r.projectId === project)
      .filter((r) => dept === "ALL" || r.department === dept)
      .filter((r) => status === "ALL" || r.status === status)
      .filter((r) => !q || `${r.drawingNo} ${r.description} ${r.projectName} ${r.sectionGroup ?? ""}`.toLowerCase().includes(q))
      .sort((a, b) => a.projectName.localeCompare(b.projectName) || a.srNo - b.srNo);
  }, [rows, project, dept, status, search]);

  return (
    <PageContainer title="Master Deliverables">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex justify-end"><Hint>Every drawing / deliverable across every PMG project, in one register.</Hint></div>
        <Button variant="ghost" size="sm" onClick={refresh} disabled={refreshing}>
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      {error && (
        <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3 mb-4">{error}</div>
      )}

      <Card className="border-border">
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search drawing no., description..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
            </div>
            <Select value={project} onValueChange={setProject}>
              <SelectTrigger className="w-56"><SelectValue placeholder="All projects" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All projects</SelectItem>
                {projects.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={dept} onValueChange={setDept}>
              <SelectTrigger className="w-40"><SelectValue placeholder="All departments" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All departments</SelectItem>
                {depts.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-36"><SelectValue placeholder="All statuses" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                {statuses.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
            <span className="text-caption text-muted-foreground tabular ml-auto">
              {rows ? `${shown.length} of ${rows.length}` : ""}
            </span>
          </div>

          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Project</TableHead>
                  <TableHead>Drawing No.</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Dept</TableHead>
                  <TableHead>Rev.</TableHead>
                  <TableHead>Deadline</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows === null && (
                  <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-10">Loading...</TableCell></TableRow>
                )}
                {rows !== null && shown.length === 0 && (
                  <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-10">No deliverables match.</TableCell></TableRow>
                )}
                {shown.map((r) => (
                  <TableRow key={r.id} className="hover:bg-muted">
                    <TableCell className="text-muted-foreground whitespace-nowrap">{r.projectName}</TableCell>
                    <TableCell className="font-mono text-caption whitespace-nowrap">{r.drawingNo}</TableCell>
                    <TableCell className="text-foreground">{r.description}</TableCell>
                    <TableCell className="text-muted-foreground">{r.department}</TableCell>
                    <TableCell className="text-muted-foreground tabular">{r.revision ?? "-"}</TableCell>
                    <TableCell className="text-muted-foreground whitespace-nowrap">{r.deadline ?? "-"}</TableCell>
                    <TableCell><Badge variant={STATUS_VARIANT[r.status] ?? "secondary"}>{r.status}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </PageContainer>
  );
}

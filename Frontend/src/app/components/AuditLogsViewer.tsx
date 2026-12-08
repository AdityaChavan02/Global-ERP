import React, { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Badge } from "./ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { Download, SlidersHorizontal } from "lucide-react";
import { useIsMobile } from "./ui/use-mobile";
import { request, API_BASE } from "../services/apiClient";

const formatVal = (val: any) => {
  if (val === null || val === undefined) return <span className="text-muted-foreground/70 italic">null</span>;
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
};

const ObjectViewer = ({ data }: { data: any }) => {
  if (!data || typeof data !== 'object') return <div className="p-4 text-body">{String(data)}</div>;

  return (
    <div className="bg-card border border-border rounded-card overflow-hidden h-full flex flex-col">
      <div className="overflow-y-auto flex-1">
        <Table className="text-caption text-left">
          <TableBody>
            {Object.entries(data).map(([key, value]) => (
              <TableRow key={key}>
                <TableCell className="px-4 py-2 font-medium text-foreground w-1/3 bg-muted/30 border-r border-border">{key}</TableCell>
                <TableCell className="px-4 py-2 text-muted-foreground break-all">{formatVal(value)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

const DiffViewer = ({ prev, curr }: { prev: any, curr: any }) => {
  const allKeys = Array.from(new Set([...Object.keys(prev || {}), ...Object.keys(curr || {})])).sort();

  return (
    <div className="bg-card border border-border rounded-card overflow-hidden w-full flex flex-col h-full">
      <div className="overflow-y-auto flex-1">
        <Table className="text-caption text-left">
          <TableHeader className="sticky top-0 z-10">
            <TableRow className="bg-muted">
              <TableHead className="text-overline text-foreground w-1/4">Field</TableHead>
              <TableHead className="text-overline text-foreground w-3/8">Previous Value</TableHead>
              <TableHead className="text-overline text-foreground w-3/8">New Value</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {allKeys.map(key => {
              const prevVal = prev?.[key];
              const currVal = curr?.[key];
              const isChanged = JSON.stringify(prevVal) !== JSON.stringify(currVal);

              return (
                <TableRow key={key} className={isChanged ? "bg-warn-soft/50" : ""}>
                  <TableCell className="px-4 py-2 font-medium text-foreground bg-muted/30 border-r border-border break-all">{key}</TableCell>
                  <TableCell className={`px-4 py-2 border-r border-border break-all ${isChanged ? 'text-crit line-through bg-crit-soft/40' : 'text-muted-foreground'}`}>{formatVal(prevVal)}</TableCell>
                  <TableCell className={`px-4 py-2 break-all ${isChanged ? 'text-good font-medium bg-good-soft/40' : 'text-muted-foreground'}`}>{formatVal(currVal)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

interface AuditLogRow {
  id: string;
  createdAt: string;
  employeeName: string | null;
  designation: string | null;
  department: string | null;
  action: string;
  moduleName: string;
  entityType: string | null;
  fieldName: string | null;
  targetEmpno: string | null;
  recordId: string | null;
  previousValue: unknown;
  newValue: unknown;
}

const PAGE_SIZE = 50;

/**
 * F0.5 - the shared audit-log viewer. Used as the dedicated `/audit` page
 * and embedded (narrowed to one department) inside ExportDashboard.
 * Visibility (who sees which rows) is enforced server-side by the
 * `audit_logs_select` RLS policy - the filters here only narrow further.
 */
export default function AuditLogsViewer({ fixedDepartment }: { fixedDepartment?: string }) {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState<AuditLogRow | null>(null);

  // On a phone only the search shows until the rest are asked for.
  const phone = useIsMobile();
  const [moreFilters, setMoreFilters] = useState(false);

  // Filters
  const [q, setQ] = useState("");
  const [actor, setActor] = useState("");
  const [targetEmpno, setTargetEmpno] = useState("");
  const [department, setDepartment] = useState(fixedDepartment || "");
  const [module, setModule] = useState("");
  const [area, setArea] = useState("");
  const [archive, setArchive] = useState<{ month: string; rows: number; sizeBefore: number; sizeStored: number }[] | null>(null);
  const [entityType, setEntityType] = useState("");
  const [field, setField] = useState("");
  const [action, setAction] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [offset, setOffset] = useState(0);

  const buildParams = () => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (actor) params.set("actor", actor);
    if (targetEmpno) params.set("targetEmpno", targetEmpno);
    if (department) params.set("department", department);
    if (module) params.set("module", module);
    if (area) params.set("area", area);
    if (entityType) params.set("entityType", entityType);
    if (field) params.set("field", field);
    if (action) params.set("action", action);
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    return params;
  };

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params = buildParams();
      params.set("limit", String(PAGE_SIZE));
      params.set("offset", String(offset));
      const res = await request<{ logs: AuditLogRow[]; total: number }>(`/audit-logs?${params.toString()}`);
      setLogs(res.logs ?? []);
      setTotal(res.total ?? 0);
    } catch (error) {
      console.error("Error fetching audit logs", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, actor, targetEmpno, department, module, area, entityType, field, action, startDate, endDate, offset]);

  // Any filter change resets to the first page.
  const setFilter = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    setOffset(0);
  };

  const exportHref = `${API_BASE}/audit-logs/export.csv?${buildParams().toString()}`;
  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = Math.min(offset + logs.length, total);

  return (
    <div className="bg-card rounded-card shadow-raised border border-border overflow-hidden mt-6">
      <div className="p-6 border-b border-border flex flex-col gap-4">
        <div className="flex flex-col @lg:flex-row @lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-section text-foreground">Audit Log</h2>
            <p className="text-body text-muted-foreground mt-1">Every tracked change, scoped to what you're allowed to see</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={fetchLogs} variant="secondary">Refresh</Button>
            <Button
              variant="outline"
              onClick={async () => {
                if (archive) { setArchive(null); return; }
                try { setArchive((await request<{ months: { month: string; rows: number; sizeBefore: number; sizeStored: number }[] }>("/audit-logs/archive")).months); } catch { setArchive([]); }
              }}
            >
              {archive ? "Hide archive" : "Older months"}
            </Button>
            <a
              href={exportHref}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary text-primary-foreground text-label font-medium rounded-field shadow-raised hover:opacity-90 transition-opacity"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </a>
          </div>
        </div>

        {archive && (
          <div className="rounded-field border border-border p-3 text-body">
            <p className="text-muted-foreground mb-2">Months older than 6 months are packed small and kept here. Each file holds every entry of that month.</p>
            {archive.length === 0 ? <p>No months are archived yet.</p> : (
              <ul className="flex flex-wrap gap-2">
                {archive.map((m) => (
                  <li key={m.month}>
                    <a className="underline text-primary" href={`${API_BASE}/audit-logs/archive/${m.month}`}>{m.month}</a>
                    <span className="text-muted-foreground"> ({m.rows} entries, {Math.max(1, Math.round(m.sizeStored / 1024))} KB)</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <Input type="text" placeholder="Search..." className="w-full md:w-48" value={q} onChange={(e) => setFilter(setQ)(e.target.value)} />
          {phone && <Button variant="outline" onClick={() => setMoreFilters((v) => !v)} aria-expanded={moreFilters}><SlidersHorizontal className="h-4 w-4" /> {moreFilters ? "Hide filters" : "More filters"}</Button>}
          <div className={phone ? (moreFilters ? "grid w-full grid-cols-2 gap-2 [&>*]:!w-full" : "hidden") : "contents"}>
          <Input type="text" placeholder="Actor..." className="w-40" value={actor} onChange={(e) => setFilter(setActor)(e.target.value)} />
          <Input type="text" placeholder="Employee EMPNO..." className="w-40" value={targetEmpno} onChange={(e) => setFilter(setTargetEmpno)(e.target.value)} />
          <Select value={department || "All"} onValueChange={(v) => setFilter(setDepartment)(v === "All" ? "" : v)} disabled={!!fixedDepartment}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Departments</SelectItem>
              <SelectItem value="HR/ADMIN">HR/ADMIN</SelectItem>
              <SelectItem value="PROCUREMENT">PROCUREMENT</SelectItem>
              <SelectItem value="ARCHITECTURE">ARCHITECTURE</SelectItem>
              <SelectItem value="MECHANICAL">MECHANICAL</SelectItem>
              <SelectItem value="ELECTRICAL">ELECTRICAL</SelectItem>
              <SelectItem value="PLUMBING">PLUMBING</SelectItem>
              <SelectItem value="STRUCTURAL">STRUCTURAL</SelectItem>
              <SelectItem value="EXPORT">EXPORT</SelectItem>
            </SelectContent>
          </Select>
          <select aria-label="Area" value={area} onChange={(e) => setFilter(setArea)(e.target.value)} className="h-9 w-48 rounded-field border border-border bg-input-background px-2 text-body">
            <option value="">All areas</option>
            <option value="corrections">Attendance corrections</option>
            <option value="attendance">Attendance</option>
            <option value="leave">Leave</option>
            <option value="payroll">Payroll and salary</option>
            <option value="employees">Employee records</option>
            <option value="access">Access and roles</option>
            <option value="signin">Sign-ins</option>
            <option value="approvals">Approvals</option>
            <option value="exports">Exports</option>
          </select>
          <Input type="text" placeholder="Module..." className="w-36" value={module} onChange={(e) => setFilter(setModule)(e.target.value)} />
          <Input type="text" placeholder="Entity type..." className="w-36" value={entityType} onChange={(e) => setFilter(setEntityType)(e.target.value)} />
          <Input type="text" placeholder="Field..." className="w-32" value={field} onChange={(e) => setFilter(setField)(e.target.value)} />
          <Input type="text" placeholder="Action..." className="w-36" value={action} onChange={(e) => setFilter(setAction)(e.target.value)} />
          <Input type="date" aria-label="From date" className="w-40" value={startDate} onChange={(e) => setFilter(setStartDate)(e.target.value)} />
          <Input type="date" aria-label="To date" className="w-40" value={endDate} onChange={(e) => setFilter(setEndDate)(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto min-w-0">
        <Table className="text-caption text-left">
          <TableHeader>
            <TableRow className="bg-muted text-muted-foreground">
              <TableHead className="text-overline whitespace-nowrap">Date & Time</TableHead>
              <TableHead className="text-overline whitespace-nowrap">Actor</TableHead>
              <TableHead className="text-overline whitespace-nowrap">Department</TableHead>
              <TableHead className="text-overline whitespace-nowrap">Action</TableHead>
              <TableHead className="text-overline whitespace-nowrap">Module</TableHead>
              <TableHead className="text-overline whitespace-nowrap">Field</TableHead>
              <TableHead className="text-overline whitespace-nowrap">Employee</TableHead>
              <TableHead className="text-overline whitespace-nowrap">Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="p-8 text-center text-muted-foreground">Loading audit logs...</TableCell>
              </TableRow>
            ) : logs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="p-8 text-center text-muted-foreground">No logs found matching criteria.</TableCell>
              </TableRow>
            ) : (
              logs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString("en-GB")}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-foreground">{log.employeeName || "System"}</div>
                    {log.designation && log.designation !== "N/A" && (
                      <div className="text-caption text-muted-foreground">{log.designation}</div>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <span className="inline-block px-2.5 py-1 bg-muted text-foreground rounded-field text-caption font-medium">
                      {log.department || "N/A"}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant={
                      log.action.includes("Deleted") ? "critical" :
                      log.action.includes("Updated") ? "default" :
                      log.action.includes("Approved") || log.action.includes("Generated") ? "success" :
                      "secondary"
                    }>
                      {log.action}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{log.moduleName}</TableCell>
                  <TableCell className="text-muted-foreground">{log.fieldName || <span className="text-muted-foreground">-</span>}</TableCell>
                  <TableCell className="font-mono text-caption text-muted-foreground">{log.targetEmpno || log.recordId || "-"}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {log.newValue ? (
                      <button
                        onClick={() => setSelectedLog(log)}
                        className="text-primary hover:underline text-caption"
                      >
                        View Changes
                      </button>
                    ) : "-"}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between px-6 py-3 border-t border-border text-caption text-muted-foreground">
        <span>{total === 0 ? "No records" : `Showing ${rangeStart}-${rangeEnd} of ${total}`}</span>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>Previous</Button>
          <Button variant="secondary" size="sm" disabled={rangeEnd >= total} onClick={() => setOffset(offset + PAGE_SIZE)}>Next</Button>
        </div>
      </div>

      <Dialog open={!!selectedLog} onOpenChange={(o) => { if (!o) setSelectedLog(null); }}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col">
          {selectedLog && (
            <>
              <DialogHeader>
                <DialogTitle className="text-section">Audit Log Details</DialogTitle>
                <p className="text-body text-muted-foreground mt-1">{selectedLog.action} - {selectedLog.moduleName} ({selectedLog.targetEmpno || selectedLog.recordId})</p>
              </DialogHeader>
              <div className="overflow-hidden flex-1 flex flex-col">
                {(selectedLog.previousValue && selectedLog.newValue) ? (
                  <DiffViewer prev={selectedLog.previousValue} curr={selectedLog.newValue} />
                ) : (
                  <div className="flex flex-col @lg:flex-row gap-6 h-full">
                    {!!selectedLog.previousValue && (
                      <div className="flex-1 overflow-hidden flex flex-col">
                        <h4 className="text-label text-muted-foreground mb-2">Previous Value</h4>
                        <ObjectViewer data={selectedLog.previousValue} />
                      </div>
                    )}
                    {!!selectedLog.newValue && (
                      <div className="flex-1 overflow-hidden flex flex-col">
                        <h4 className="text-label text-muted-foreground mb-2">New Value</h4>
                        <ObjectViewer data={selectedLog.newValue} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

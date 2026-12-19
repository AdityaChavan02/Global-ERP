import React, { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Badge } from "./ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { ResizableDrawer } from "./ui/resizable-drawer";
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
  targetName?: string | null;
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
  const [department, setDepartment] = useState(fixedDepartment || "");
  const [area, setArea] = useState("");
  const [archive, setArchive] = useState<{ month: string; rows: number; sizeBefore: number; sizeStored: number }[] | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [offset, setOffset] = useState(0);

  const buildParams = () => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (department) params.set("department", department);
    if (area) params.set("area", area);
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    return params;
  };

  const fetchLogs = async () => {
    setLoading((v) => v);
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
  }, [q, department, area, startDate, endDate, offset]);

  // Any filter change resets to the first page.
  const setFilter = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    setOffset(0);
  };

  const exportHref = `${API_BASE}/audit-logs/export.csv?${buildParams().toString()}`;
  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = Math.min(offset + logs.length, total);

  return (
    <div className="mt-2 min-w-0">
      <div className="flex flex-col gap-4 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-body text-muted-foreground">Every tracked change, scoped to what you're allowed to see</p>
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

        <div className="flex flex-wrap items-center gap-2">
          <Input type="text" placeholder="Search anything..." className="w-full md:w-64" value={q} onChange={(e) => setFilter(setQ)(e.target.value)} />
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
          <Input type="date" aria-label="From date" className="w-40" value={startDate} onChange={(e) => setFilter(setStartDate)(e.target.value)} />
          <Input type="date" aria-label="To date" className="w-40" value={endDate} onChange={(e) => setFilter(setEndDate)(e.target.value)} />
        </div>
      </div>

      <div className="min-w-0 rounded-card border border-border">
        <Table className="text-caption text-left">
          <TableHeader>
            <TableRow className="bg-muted text-muted-foreground">
              <TableHead className="text-overline whitespace-nowrap">Date & Time</TableHead>
              <TableHead className="text-overline">Who</TableHead>
              <TableHead className="text-overline">What happened</TableHead>
              <TableHead className="text-overline">About</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={4} className="p-8 text-center text-muted-foreground">Loading audit logs...</TableCell>
              </TableRow>
            ) : logs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="p-8 text-center text-muted-foreground">No logs found matching criteria.</TableCell>
              </TableRow>
            ) : (
              logs.map((log) => (
                <TableRow key={log.id} onClick={() => setSelectedLog(log)} className="cursor-pointer hover:bg-muted/40">
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString("en-GB")}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-foreground">{log.employeeName || "System"}</div>
                    <div className="text-caption text-muted-foreground">{[log.designation && log.designation !== "N/A" ? log.designation : null, log.department].filter(Boolean).join(" · ")}</div>
                  </TableCell>
                  <TableCell className="max-w-[28rem]">
                    <div className="text-foreground [overflow-wrap:anywhere]">{log.action}</div>
                    <div className="text-caption text-muted-foreground">{log.moduleName}</div>
                  </TableCell>
                  <TableCell className="text-foreground">{log.targetName || log.targetEmpno || "-"}</TableCell>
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

      <ResizableDrawer open={!!selectedLog} onClose={() => setSelectedLog(null)} title="Audit entry" subtitle={selectedLog ? new Date(selectedLog.createdAt).toLocaleString("en-GB") : undefined}>
        {selectedLog && (
          <div className="space-y-4 p-4 md:p-5">
            <div className="rounded-card border border-border">
              <Table className="text-caption text-left">
                <TableBody>
                  {([
                    ["What happened", selectedLog.action],
                    ["Done by", [selectedLog.employeeName || "System", selectedLog.designation && selectedLog.designation !== "N/A" ? selectedLog.designation : null].filter(Boolean).join(", ")],
                    ["Department", selectedLog.department],
                    ["About", selectedLog.targetName ? `${selectedLog.targetName} (${selectedLog.targetEmpno})` : selectedLog.targetEmpno],
                    ["Where", selectedLog.moduleName],
                    ["Record", selectedLog.entityType ? `${selectedLog.entityType}${selectedLog.recordId ? ` ${selectedLog.recordId}` : ""}` : selectedLog.recordId],
                    ["Field changed", selectedLog.fieldName],
                  ] as [string, string | null | undefined][]).filter(([, v]) => v).map(([k, v]) => (
                    <TableRow key={k}>
                      <TableCell className="w-1/3 bg-muted/30 px-4 py-2 font-medium text-foreground">{k}</TableCell>
                      <TableCell className="px-4 py-2 text-foreground [overflow-wrap:anywhere]">{v}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {(selectedLog.previousValue || selectedLog.newValue) ? (
              (selectedLog.previousValue && selectedLog.newValue) ? (
                <div><h4 className="mb-2 text-label text-muted-foreground">What changed</h4><DiffViewer prev={selectedLog.previousValue} curr={selectedLog.newValue} /></div>
              ) : (
                <div><h4 className="mb-2 text-label text-muted-foreground">{selectedLog.newValue ? "New values" : "Previous values"}</h4><ObjectViewer data={selectedLog.newValue || selectedLog.previousValue} /></div>
              )
            ) : <p className="text-caption text-muted-foreground">No further details were recorded for this entry.</p>}
          </div>
        )}
      </ResizableDrawer>
    </div>
  );
}

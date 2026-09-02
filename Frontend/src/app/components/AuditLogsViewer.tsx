import React, { useState, useEffect } from "react";
import axios from "axios";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Badge } from "./ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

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

export default function AuditLogsViewer({ fixedDepartment }: { fixedDepartment?: string }) {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState<any | null>(null);

  // Filters
  const [employee, setEmployee] = useState("");
  const [department, setDepartment] = useState(fixedDepartment || "");
  const [module, setModule] = useState("");
  const [actionType, setActionType] = useState("");

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (employee) params.append("employee", employee);
      if (department) params.append("department", department);
      if (module) params.append("module", module);
      if (actionType) params.append("actionType", actionType);

      const res = await axios.get(`/api/audit-logs?${params.toString()}`);
      setLogs(res.data);
    } catch (error) {
      console.error("Error fetching audit logs", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [employee, department, module, actionType]);

  return (
    <div className="bg-card rounded-card shadow-raised border border-border overflow-hidden mt-6">
      <div className="p-6 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-section text-foreground">System Audit Logs</h2>
          <p className="text-body text-muted-foreground mt-1">Track activity and changes across the system</p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3">
          <Input
            type="text"
            placeholder="Search User..."
            className="w-48"
            value={employee}
            onChange={(e) => setEmployee(e.target.value)}
          />
          <Select value={department || "All"} onValueChange={(v) => setDepartment(v === "All" ? "" : v)} disabled={!!fixedDepartment}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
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
          <Button onClick={fetchLogs}>Refresh</Button>
        </div>
      </div>

      <div className="overflow-x-auto min-w-0">
        <Table className="text-caption text-left">
          <TableHeader>
            <TableRow className="bg-muted text-muted-foreground">
              <TableHead className="text-overline whitespace-nowrap">Date & Time</TableHead>
              <TableHead className="text-overline whitespace-nowrap">User</TableHead>
              <TableHead className="text-overline whitespace-nowrap">Department</TableHead>
              <TableHead className="text-overline whitespace-nowrap">Action</TableHead>
              <TableHead className="text-overline whitespace-nowrap">Module</TableHead>
              <TableHead className="text-overline whitespace-nowrap">Record ID</TableHead>
              <TableHead className="text-overline whitespace-nowrap">Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="p-8 text-center text-muted-foreground">Loading audit logs...</TableCell>
              </TableRow>
            ) : logs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="p-8 text-center text-muted-foreground">No logs found matching criteria.</TableCell>
              </TableRow>
            ) : (
              logs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString()}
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
                  <TableCell className="font-mono text-caption text-muted-foreground">{log.recordId || "-"}</TableCell>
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

      <Dialog open={!!selectedLog} onOpenChange={(o) => { if (!o) setSelectedLog(null); }}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col">
          {selectedLog && (
            <>
              <DialogHeader>
                <DialogTitle className="text-section">Audit Log Details</DialogTitle>
                <p className="text-body text-muted-foreground mt-1">{selectedLog.action} - {selectedLog.moduleName} ({selectedLog.recordId})</p>
              </DialogHeader>
              <div className="overflow-hidden flex-1 flex flex-col">
                {(selectedLog.previousValue && selectedLog.newValue) ? (
                  <DiffViewer prev={selectedLog.previousValue} curr={selectedLog.newValue} />
                ) : (
                  <div className="flex flex-col md:flex-row gap-6 h-full">
                    {selectedLog.previousValue && (
                      <div className="flex-1 overflow-hidden flex flex-col">
                        <h4 className="text-label text-muted-foreground mb-2">Previous Value</h4>
                        <ObjectViewer data={selectedLog.previousValue} />
                      </div>
                    )}
                    {selectedLog.newValue && (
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

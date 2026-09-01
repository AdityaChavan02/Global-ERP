import React, { useState, useEffect } from "react";
import axios from "axios";

const formatVal = (val: any) => {
  if (val === null || val === undefined) return <span className="text-muted-foreground/70 italic">null</span>;
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
};

const ObjectViewer = ({ data }: { data: any }) => {
  if (!data || typeof data !== 'object') return <div className="p-4 text-sm">{String(data)}</div>;
  
  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden h-full flex flex-col">
      <div className="overflow-y-auto flex-1">
        <table className="w-full text-sm text-left">
          <tbody className="divide-y divide-border">
            {Object.entries(data).map(([key, value]) => (
              <tr key={key} className="hover:bg-muted/50">
                <td className="px-4 py-2 font-medium text-foreground w-1/3 bg-muted/30 border-r border-border">{key}</td>
                <td className="px-4 py-2 text-muted-foreground break-all">{formatVal(value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const DiffViewer = ({ prev, curr }: { prev: any, curr: any }) => {
  const allKeys = Array.from(new Set([...Object.keys(prev || {}), ...Object.keys(curr || {})])).sort();
  
  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden w-full flex flex-col h-full">
      <div className="overflow-y-auto flex-1">
        <table className="w-full text-sm text-left">
          <thead className="bg-muted border-b border-border sticky top-0 z-10">
            <tr>
              <th className="px-4 py-3 font-semibold text-foreground w-1/4 shadow-sm">Field</th>
              <th className="px-4 py-3 font-semibold text-foreground w-3/8 shadow-sm">Previous Value</th>
              <th className="px-4 py-3 font-semibold text-foreground w-3/8 shadow-sm">New Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {allKeys.map(key => {
              const prevVal = prev?.[key];
              const currVal = curr?.[key];
              const isChanged = JSON.stringify(prevVal) !== JSON.stringify(currVal);

              return (
                <tr key={key} className={isChanged ? "bg-yellow-50/30" : "hover:bg-muted/50"}>
                  <td className="px-4 py-2 font-medium text-foreground bg-muted/30 border-r border-border break-all">{key}</td>
                  <td className={`px-4 py-2 border-r border-border break-all ${isChanged ? 'text-red-600 line-through bg-red-50/20' : 'text-muted-foreground'}`}>{formatVal(prevVal)}</td>
                  <td className={`px-4 py-2 break-all ${isChanged ? 'text-green-700 font-medium bg-green-50/20' : 'text-muted-foreground'}`}>{formatVal(currVal)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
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
    <div className="bg-card rounded-xl shadow-lg border border-border overflow-hidden mt-6">
      <div className="p-6 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-foreground">System Audit Logs</h2>
          <p className="text-sm text-muted-foreground mt-1">Track activity and changes across the system</p>
        </div>
        
        {/* Filters */}
        <div className="flex flex-wrap gap-3">
          <input 
            type="text" 
            placeholder="Search User..."
            className="px-4 py-2 border border-border rounded-lg text-sm"
            value={employee}
            onChange={(e) => setEmployee(e.target.value)}
          />
          <select 
            className="px-4 py-2 border border-border rounded-lg text-sm bg-card disabled:opacity-50"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            disabled={!!fixedDepartment}
          >
            <option value="">All Departments</option>
            <option value="HR/ADMIN">HR/ADMIN</option>
            <option value="PROCUREMENT">PROCUREMENT</option>
            <option value="ARCHITECTURE">ARCHITECTURE</option>
            <option value="MECHANICAL">MECHANICAL</option>
            <option value="ELECTRICAL">ELECTRICAL</option>
            <option value="PLUMBING">PLUMBING</option>
            <option value="STRUCTURAL">STRUCTURAL</option>
            <option value="EXPORT">EXPORT</option>
          </select>
          <button 
            onClick={fetchLogs}
            className="bg-blue-600 hover:bg-blue-700 text-primary-foreground px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            Refresh
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-muted text-muted-foreground text-sm border-b border-border">
              <th className="p-4 font-semibold whitespace-nowrap">Date & Time</th>
              <th className="p-4 font-semibold whitespace-nowrap">User</th>
              <th className="p-4 font-semibold whitespace-nowrap">Department</th>
              <th className="p-4 font-semibold whitespace-nowrap">Action</th>
              <th className="p-4 font-semibold whitespace-nowrap">Module</th>
              <th className="p-4 font-semibold whitespace-nowrap">Record ID</th>
              <th className="p-4 font-semibold whitespace-nowrap">Details</th>
            </tr>
          </thead>
          <tbody className="text-sm">
            {loading ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-muted-foreground">Loading audit logs...</td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-muted-foreground">No logs found matching criteria.</td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id} className="border-b border-border hover:bg-muted/50 transition-colors">
                  <td className="p-4 whitespace-nowrap text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="p-4">
                    <div className="font-medium text-foreground">{log.employeeName || "System"}</div>
                    {log.designation && log.designation !== "N/A" && (
                      <div className="text-xs text-muted-foreground">{log.designation}</div>
                    )}
                  </td>
                  <td className="p-4 text-muted-foreground">
                    <span className="inline-block px-2.5 py-1 bg-muted text-foreground rounded-md text-xs font-medium">
                      {log.department || "N/A"}
                    </span>
                  </td>
                  <td className="p-4">
                    <span className={`inline-block px-2.5 py-1 rounded-md text-xs font-medium ${
                      log.action.includes("Deleted") ? "bg-red-100 text-red-700" :
                      log.action.includes("Updated") ? "bg-blue-100 text-blue-700" :
                      log.action.includes("Approved") || log.action.includes("Generated") ? "bg-green-100 text-green-700" :
                      "bg-muted text-foreground"
                    }`}>
                      {log.action}
                    </span>
                  </td>
                  <td className="p-4 text-muted-foreground">{log.moduleName}</td>
                  <td className="p-4 font-mono text-xs text-muted-foreground">{log.recordId || "-"}</td>
                  <td className="p-4 text-muted-foreground">
                    {log.newValue ? (
                      <button 
                        onClick={() => setSelectedLog(log)}
                        className="text-blue-600 hover:underline text-xs"
                      >
                        View Changes
                      </button>
                    ) : "-"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selectedLog && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
            <div className="p-6 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-foreground">Audit Log Details</h3>
                <p className="text-sm text-muted-foreground mt-1">{selectedLog.action} - {selectedLog.moduleName} ({selectedLog.recordId})</p>
              </div>
              <button onClick={() => setSelectedLog(null)} className="text-muted-foreground hover:text-foreground font-medium px-4 py-2 rounded-md hover:bg-muted transition-colors">Close</button>
            </div>
            <div className="p-6 overflow-hidden flex-1 flex flex-col">
              {(selectedLog.previousValue && selectedLog.newValue) ? (
                <DiffViewer prev={selectedLog.previousValue} curr={selectedLog.newValue} />
              ) : (
                <div className="flex flex-col md:flex-row gap-6 h-full">
                  {selectedLog.previousValue && (
                    <div className="flex-1 overflow-hidden flex flex-col">
                      <h4 className="text-sm font-semibold text-muted-foreground mb-2">Previous Value</h4>
                      <ObjectViewer data={selectedLog.previousValue} />
                    </div>
                  )}
                  {selectedLog.newValue && (
                    <div className="flex-1 overflow-hidden flex flex-col">
                      <h4 className="text-sm font-semibold text-muted-foreground mb-2">New Value</h4>
                      <ObjectViewer data={selectedLog.newValue} />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

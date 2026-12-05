import React, { useState, useEffect } from "react";
import axios from "axios";
import { Activity, Clock, User, CheckCircle, Edit3, Trash2, FileText } from "lucide-react";

export default function ActivityTimeline({ recordId }: { recordId: string }) {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTimeline = async () => {
      try {
        const res = await axios.get(`/api/audit-logs/employee/${recordId}`);
        setLogs(res.data);
      } catch (error) {
        console.error("Error fetching activity timeline", error);
      } finally {
        setLoading(false);
      }
    };
    if (recordId) {
      fetchTimeline();
    }
  }, [recordId]);

  const getIcon = (action: string) => {
    if (action.includes("Approved") || action.includes("Created")) return <CheckCircle className="w-4 h-4 text-good" />;
    if (action.includes("Updated") || action.includes("Edited")) return <Edit3 className="w-4 h-4 text-primary" />;
    if (action.includes("Deleted") || action.includes("Removed")) return <Trash2 className="w-4 h-4 text-destructive" />;
    if (action.includes("Generated") || action.includes("Document")) return <FileText className="w-4 h-4 text-primary" />;
    return <Activity className="w-4 h-4 text-muted-foreground" />;
  };

  return (
    <div className="bg-card rounded-xl shadow border border-border p-6 mt-6">
      <h3 className="text-section font-semibold text-primary mb-4 flex items-center gap-2">
        <Clock className="w-5 h-5" />
        Activity Timeline
      </h3>
      
      {loading ? (
        <div className="text-muted-foreground py-4 text-center">Loading timeline...</div>
      ) : logs.length === 0 ? (
        <div className="text-muted-foreground py-4 text-center">No recent activity recorded for this employee.</div>
      ) : (
        <div className="relative border-l border-border ml-3 pl-6 space-y-6">
          {logs.map((log) => (
            <div key={log.id} className="relative">
              <div className="absolute -left-9 top-1 bg-card p-1 rounded-full border border-border shadow-sm">
                {getIcon(log.action)}
              </div>
              <div className="bg-muted p-4 rounded-lg border border-border hover:shadow-sm transition-shadow">
                <div className="flex justify-between items-start mb-2">
                  <div className="font-medium text-foreground">{log.action}</div>
                  <div className="text-caption text-muted-foreground whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString("en-GB")}
                  </div>
                </div>
                <div className="text-caption text-muted-foreground flex items-center gap-2 mt-2 pt-2 border-t border-border">
                  <User className="w-3.5 h-3.5 text-muted-foreground/70" />
                  <span className="font-medium text-foreground">{log.employeeName || "System"}</span> 
                  {log.designation && log.designation !== "N/A" && (
                    <span className="text-muted-foreground/70">({log.designation})</span>
                  )}
                  <span className="text-caption bg-secondary text-muted-foreground px-2 py-0.5 rounded-full ml-auto">
                    {log.department || "Admin"}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

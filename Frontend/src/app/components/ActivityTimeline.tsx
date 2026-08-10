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
    if (action.includes("Approved") || action.includes("Created")) return <CheckCircle size={16} className="text-green-500" />;
    if (action.includes("Updated") || action.includes("Edited")) return <Edit3 size={16} className="text-blue-500" />;
    if (action.includes("Deleted") || action.includes("Removed")) return <Trash2 size={16} className="text-red-500" />;
    if (action.includes("Generated") || action.includes("Document")) return <FileText size={16} className="text-purple-500" />;
    return <Activity size={16} className="text-gray-500" />;
  };

  return (
    <div className="bg-white rounded-xl shadow border border-gray-100 p-6 mt-6">
      <h3 className="text-lg font-semibold text-[#010073] mb-4 flex items-center gap-2">
        <Clock size={20} />
        Activity Timeline
      </h3>
      
      {loading ? (
        <div className="text-gray-500 py-4 text-center">Loading timeline...</div>
      ) : logs.length === 0 ? (
        <div className="text-gray-500 py-4 text-center">No recent activity recorded for this employee.</div>
      ) : (
        <div className="relative border-l border-gray-200 ml-3 pl-6 space-y-6">
          {logs.map((log) => (
            <div key={log.id} className="relative">
              <div className="absolute -left-9 top-1 bg-white p-1 rounded-full border border-gray-200 shadow-sm">
                {getIcon(log.action)}
              </div>
              <div className="bg-gray-50 p-4 rounded-lg border border-gray-100 hover:shadow-sm transition-shadow">
                <div className="flex justify-between items-start mb-2">
                  <div className="font-medium text-gray-900">{log.action}</div>
                  <div className="text-xs text-gray-500 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </div>
                </div>
                <div className="text-sm text-gray-600 flex items-center gap-2 mt-2 pt-2 border-t border-gray-200">
                  <User size={14} className="text-gray-400" />
                  <span className="font-medium text-gray-700">{log.employeeName || "System"}</span> 
                  {log.designation && log.designation !== "N/A" && (
                    <span className="text-gray-400">({log.designation})</span>
                  )}
                  <span className="text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full ml-auto">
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

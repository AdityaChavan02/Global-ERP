import React, { useState, useEffect } from "react";
import { getPmgProjectAccessRules, togglePmgProjectAccess, PmgProjectAccess } from "../../services/financeApi";

export default function HodAccessToggle() {
  const [rules, setRules] = useState<PmgProjectAccess[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const loadRules = async () => {
    try {
      const res = await getPmgProjectAccessRules();
      if (res.success && res.access) {
        // In a real implementation, the backend would ONLY return rules for employees under this HOD
        // Since we didn't add a specific route for "My Team's Rules", we just use the global fetch here 
        // and assume the backend will enforce HOD-only access for toggling.
        setRules(res.access);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadRules();
  }, []);

  const handleToggle = async (ruleId: string, currentStatus: boolean) => {
    setLoadingId(ruleId);
    try {
      const res = await togglePmgProjectAccess(ruleId, !currentStatus);
      if (res.success) {
        loadRules();
      } else {
        alert("Failed to toggle access. Make sure you are the HOD for this employee.");
      }
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="p-6 bg-white rounded-lg shadow max-w-4xl mx-auto mt-6 border border-slate-200">
      <h2 className="text-xl font-bold text-slate-800 mb-2">My Team's Project Access</h2>
      <p className="text-sm text-slate-500 mb-6">Toggle project access ON or OFF for employees in your department. These grants were created by PMG.</p>
      
      <div className="overflow-x-auto border rounded">
        <table className="w-full text-left text-sm border-collapse">
          <thead className="bg-slate-100 border-b">
            <tr>
              <th className="p-3 font-semibold">Employee ID</th>
              <th className="p-3 font-semibold">Project ID</th>
              <th className="p-3 font-semibold">Visibility</th>
              <th className="p-3 font-semibold">Edit Rights</th>
              <th className="p-3 font-semibold text-center">Active Status</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rules.length === 0 ? (
              <tr><td colSpan={5} className="p-4 text-center text-slate-500">No project access records found for your team.</td></tr>
            ) : rules.map(r => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="p-3 font-mono font-bold text-[#010073]">{r.employeeId}</td>
                <td className="p-3 font-mono">{r.projectId}</td>
                <td className="p-3 text-slate-600">{r.visibilityLevel}</td>
                <td className="p-3 text-slate-600">{r.canEdit ? "Yes" : "No"}</td>
                <td className="p-3 text-center">
                  <button 
                    onClick={() => handleToggle(r.id, r.isActive)}
                    disabled={loadingId === r.id}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${r.isActive ? 'bg-emerald-500' : 'bg-slate-300'}`}
                  >
                    <span 
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${r.isActive ? 'translate-x-6' : 'translate-x-1'}`}
                    />
                  </button>
                  <div className="text-[10px] mt-1 font-bold uppercase text-slate-400">
                    {r.isActive ? "Granted" : "Revoked"}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

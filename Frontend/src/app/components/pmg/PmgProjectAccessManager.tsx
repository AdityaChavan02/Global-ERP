import React, { useState, useEffect } from "react";
import { getPmgProjectAccessRules, grantPmgProjectAccess, PmgProjectAccess } from "../../services/financeApi";

// Note: In a real implementation you'd fetch the actual projects and employees
// For this standalone component, we provide inputs for their IDs

export default function PmgProjectAccessManager() {
  const [rules, setRules] = useState<PmgProjectAccess[]>([]);
  const [projectId, setProjectId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [visibilityLevel, setVisibilityLevel] = useState("Basic");
  const [canEdit, setCanEdit] = useState(false);
  const [loading, setLoading] = useState(false);

  const loadRules = async () => {
    try {
      const res = await getPmgProjectAccessRules();
      if (res.success && res.access) {
        setRules(res.access);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadRules();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await grantPmgProjectAccess({ projectId, employeeId, visibilityLevel, canEdit });
      if (res.success) {
        alert("Access granted successfully");
        setProjectId("");
        setEmployeeId("");
        setCanEdit(false);
        loadRules();
      } else {
        alert("Failed to grant access");
      }
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 bg-card rounded-lg shadow max-w-4xl mx-auto mt-6 border border-border">
      <h2 className="text-xl font-bold text-foreground mb-4">PMG Project Access Manager</h2>
      <p className="text-sm text-muted-foreground mb-6">Assign data visibility and edit rights to specific employees for projects. Only PMG can grant these rights.</p>
      
      <form onSubmit={handleSubmit} className="mb-8 grid grid-cols-1 md:grid-cols-5 gap-4 items-end bg-muted p-4 rounded border border-border">
        <div>
          <label className="block text-xs font-bold text-foreground mb-1">Project ID</label>
          <input required type="text" value={projectId} onChange={e => setProjectId(e.target.value)} placeholder="e.g. 1007" className="w-full px-3 py-2 border rounded text-sm" />
        </div>
        <div>
          <label className="block text-xs font-bold text-foreground mb-1">Employee ID</label>
          <input required type="text" value={employeeId} onChange={e => setEmployeeId(e.target.value)} placeholder="e.g. EMP001" className="w-full px-3 py-2 border rounded text-sm" />
        </div>
        <div>
          <label className="block text-xs font-bold text-foreground mb-1">Visibility Level</label>
          <select value={visibilityLevel} onChange={e => setVisibilityLevel(e.target.value)} className="w-full px-3 py-2 border rounded text-sm">
            <option value="Basic">Basic (Status only)</option>
            <option value="Financials">Financials (Billing & Collections)</option>
            <option value="Full">Full Access</option>
          </select>
        </div>
        <div className="flex items-center h-9">
          <label className="flex items-center gap-2 text-sm font-bold text-foreground cursor-pointer">
            <input type="checkbox" checked={canEdit} onChange={e => setCanEdit(e.target.checked)} className="w-4 h-4 rounded text-primary" />
            Allow Editing
          </label>
        </div>
        <div>
          <button disabled={loading} type="submit" className="w-full bg-primary text-primary-foreground font-bold py-2 rounded text-sm hover:bg-blue-900 transition-colors">
            {loading ? "Saving..." : "Grant Access"}
          </button>
        </div>
      </form>

      <div>
        <h3 className="text-sm font-bold text-foreground mb-3">Current Active Grants</h3>
        <div className="overflow-x-auto border rounded">
          <table className="w-full text-left text-sm border-collapse">
            <thead className="bg-muted border-b">
              <tr>
                <th className="p-3 font-semibold">Project ID</th>
                <th className="p-3 font-semibold">Employee ID</th>
                <th className="p-3 font-semibold">Visibility</th>
                <th className="p-3 font-semibold">Can Edit?</th>
                <th className="p-3 font-semibold">Status (by HOD)</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rules.length === 0 ? (
                <tr><td colSpan={5} className="p-4 text-center text-muted-foreground">No access rules found.</td></tr>
              ) : rules.map(r => (
                <tr key={r.id} className="hover:bg-muted">
                  <td className="p-3 font-mono">{r.projectId}</td>
                  <td className="p-3 font-mono">{r.employeeId}</td>
                  <td className="p-3">{r.visibilityLevel}</td>
                  <td className="p-3">
                    {r.canEdit ? <span className="text-emerald-600 font-bold">Yes</span> : <span className="text-muted-foreground/70">No</span>}
                  </td>
                  <td className="p-3">
                    {r.isActive ? <span className="px-2 py-1 bg-emerald-100 text-emerald-800 text-xs rounded-full font-bold">Active</span> : <span className="px-2 py-1 bg-red-100 text-red-800 text-xs rounded-full font-bold">Revoked</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

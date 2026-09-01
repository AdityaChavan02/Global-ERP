import { useState, useMemo, useEffect } from "react";
import { Search, X, RefreshCw, Edit2, Plus } from "lucide-react";
import {
  getBillingCollections,
  updateBillingCollectionEntry,
  upsertBillingCollectionMonth,
  getPmgProjectAccessRules,
  PmgProjectAccess,
  PmgBillingCollectionEntry,
} from "../services/financeApi";
import AddBillingRecordModal from "./finance/AddBillingRecordModal";

const getMonthStr = (d: Date) => d.toLocaleString("en-US", { month: "short", year: "2-digit" }).toUpperCase().replace(" ", "-");
const now = new Date();
const lastMonthStr = getMonthStr(new Date(now.getFullYear(), now.getMonth() - 1, 1));
const nextMonthStr = getMonthStr(new Date(now.getFullYear(), now.getMonth() + 1, 1));

export default function FinanceProjectBilling() {
  const [entries, setEntries] = useState<PmgBillingCollectionEntry[]>([]);
  const [accessRules, setAccessRules] = useState<PmgProjectAccess[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(new Date().toLocaleTimeString());
  const [projectSearch, setProjectSearch] = useState("");
  const [editingEntry, setEditingEntry] = useState<PmgBillingCollectionEntry | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // Edit states
  const [editOpeningOrder, setEditOpeningOrder] = useState("");
  const [editCurrentOpenOrder, setEditCurrentOpenOrder] = useState("");
  const [editLMBudget, setEditLMBudget] = useState("0");
  const [editLMActual, setEditLMActual] = useState("0");
  const [editNMBudget, setEditNMBudget] = useState("0");
  const [editNMActual, setEditNMActual] = useState("0");

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [res, accessRes] = await Promise.all([
        getBillingCollections(),
        getPmgProjectAccessRules()
      ]);
      if (res.success && res.data) setEntries(res.data);
      if (accessRes.success && accessRes.access) setAccessRules(accessRes.access);
    } catch (err) {
      console.warn("Error loading billing data", err);
    } finally {
      setIsLoading(false);
      setLastRefresh(new Date().toLocaleTimeString());
    }
  };

  useEffect(() => { loadData(); }, []);

  // Helper to check if current user can edit a specific project
  const checkCanEdit = (projectId: string | undefined) => {
    // If the user is PMG, they'd ideally be checked differently, but since we fetch all access rules,
    // we assume backend handles PMG override, or we just rely on backend 403.
    // For UI purposes, we'll let the button be enabled if we don't have explicit restriction or if we find a rule granting edit.
    if (!projectId) return false;
    const rule = accessRules.find(r => r.projectId === projectId);
    // If no rule found, they might be PMG or an admin, so default to enabled and let backend reject.
    // If rule found, strictly follow canEdit.
    return rule ? rule.canEdit : true;
  };

  const openEdit = (entry: PmgBillingCollectionEntry) => {
    if (!checkCanEdit(entry.projectId)) {
      alert("You do not have edit rights for this project.");
      return;
    }
    setEditingEntry(entry);
    setEditOpeningOrder(entry.openingOrder.toString());
    setEditCurrentOpenOrder(entry.currentOpenOrder.toString());
    
    const getAmt = (month: string, isActual: boolean) => 
      entry.months?.find(m => m.metric === 'Billing' && m.month === month && m.isActual === isActual)?.amount || 0;
      
    setEditLMBudget(getAmt(lastMonthStr, false).toString());
    setEditLMActual(getAmt(lastMonthStr, true).toString());
    setEditNMBudget(getAmt(nextMonthStr, false).toString());
    setEditNMActual(getAmt(nextMonthStr, true).toString());
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    try {
      await updateBillingCollectionEntry(editingEntry.id, {
        openingOrder: Number(editOpeningOrder),
        currentOpenOrder: Number(editCurrentOpenOrder),
      });
      await Promise.all([
        upsertBillingCollectionMonth(editingEntry.id, { metric: 'Billing', month: lastMonthStr, amount: Number(editLMBudget), isActual: false }),
        upsertBillingCollectionMonth(editingEntry.id, { metric: 'Billing', month: lastMonthStr, amount: Number(editLMActual), isActual: true }),
        upsertBillingCollectionMonth(editingEntry.id, { metric: 'Billing', month: nextMonthStr, amount: Number(editNMBudget), isActual: false }),
        upsertBillingCollectionMonth(editingEntry.id, { metric: 'Billing', month: nextMonthStr, amount: Number(editNMActual), isActual: true }),
      ]);
      await loadData(); // refresh all to get fresh months
    } catch (err: any) {
      console.error("Failed to update", err);
      alert("Update failed: " + (err.message || "Access Denied"));
    } finally {
      setEditingEntry(null);
    }
  };

  const filteredEntries = useMemo(() => {
    return entries.filter((c) => {
      const q = projectSearch.toLowerCase();
      if (!q) return true;
      return c.projectName.toLowerCase().includes(q) || (c.projectId && c.projectId.toLowerCase().includes(q));
    });
  }, [entries, projectSearch]);

  // Show the "Add" button only when the user can edit at least one project.
  const canAddRecord = useMemo(
    () => entries.length === 0 || entries.some((e) => checkCanEdit(e.projectId)),
    [entries, accessRules]
  );

  const totalActualBillingYTD = filteredEntries.reduce((acc, p) => {
    const ytd = (p.months?.filter(m => m.metric === 'Billing' && m.isActual) || []).reduce((sum, m) => sum + m.amount, 0);
    return acc + ytd;
  }, 0);

  return (
    <div className="bg-slate-50 font-sans text-slate-800 min-h-screen flex flex-col">
      <header className="bg-white border-b border-slate-200 shadow-sm px-6 py-4 flex items-center justify-between">
        <h1 className="text-lg font-bold text-slate-900 tracking-wide">Project Billing</h1>
        <div className="flex items-center gap-3">
          {canAddRecord && (
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-1.5 bg-[#010073] text-white text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-[#01005a] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Add Billing Record
            </button>
          )}
          <button onClick={loadData} className="flex items-center gap-1.5 text-slate-500 hover:text-[#010073] text-xs transition-colors">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Refreshed {lastRefresh}</span>
          </button>
        </div>
      </header>

      {showAddModal && (
        <AddBillingRecordModal
          recordType="BILLING"
          entries={entries}
          onClose={() => setShowAddModal(false)}
          onSaved={loadData}
        />
      )}

      <div className="bg-white px-6 py-3 border-b border-slate-200 flex flex-wrap items-center gap-4">
        <div className="relative w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text" value={projectSearch} onChange={(e) => setProjectSearch(e.target.value)}
            placeholder="Search Project (Name or Code)…"
            className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#010073]"
          />
        </div>
        {projectSearch && (
          <button onClick={() => setProjectSearch("")} className="flex items-center gap-1 px-2 py-1 text-xs font-semibold text-slate-500 bg-slate-100 hover:bg-slate-200 rounded border border-slate-200">
            <X className="w-3 h-3" /> Clear Filters
          </button>
        )}
      </div>

      <main className="flex-1 p-6 lg:p-8 max-w-[1700px] mx-auto w-full space-y-6">
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 flex flex-col">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Total {lastMonthStr} Actual</h3>
            <div className="text-2xl font-extrabold text-[#010073]">
              ₹{filteredEntries.reduce((acc, p) => acc + (p.months?.find(m => m.metric === 'Billing' && m.month === lastMonthStr && m.isActual)?.amount || 0), 0).toLocaleString("en-IN")}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 flex flex-col">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Total {nextMonthStr} Budget</h3>
            <div className="text-2xl font-extrabold text-[#010073]">
              ₹{filteredEntries.reduce((acc, p) => acc + (p.months?.find(m => m.metric === 'Billing' && m.month === nextMonthStr && !m.isActual)?.amount || 0), 0).toLocaleString("en-IN")}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 flex flex-col">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Total Actual Billing (YTD)</h3>
            <div className="text-2xl font-extrabold text-emerald-600">₹{totalActualBillingYTD.toLocaleString("en-IN")}</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="px-4 py-3.5 text-[11px] font-bold uppercase text-left border-r border-slate-200">Project Code</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold uppercase text-left border-r border-slate-200">Project Name</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold uppercase text-left border-r border-slate-200">{lastMonthStr} Budget (₹)</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold uppercase text-left border-r border-slate-200">{lastMonthStr} Actual (₹)</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold uppercase text-left border-r border-slate-200">{nextMonthStr} Budget (₹)</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold uppercase text-left border-r border-slate-200">{nextMonthStr} Actual (₹)</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold uppercase text-left border-r border-slate-200">Actual Billing (YTD)</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold uppercase text-left">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredEntries.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-400 font-semibold">No projects found.</td></tr>
                ) : (
                  filteredEntries.map((entry, idx) => {
                    const getAmt = (month: string, isActual: boolean) => 
                      entry.months?.find(m => m.metric === 'Billing' && m.month === month && m.isActual === isActual)?.amount || 0;
                    
                    const actualBillingYTD = (entry.months?.filter(m => m.metric === 'Billing' && m.isActual) || []).reduce((sum, m) => sum + m.amount, 0);
                    const canEdit = checkCanEdit(entry.projectId);

                    return (
                      <tr key={entry.id} className={`hover:bg-blue-50/50 ${idx % 2 === 0 ? "bg-white" : "bg-slate-50/60"}`}>
                        <td className="px-4 py-3.5 font-mono font-bold text-[#010073] whitespace-nowrap">{entry.projectId || "—"}</td>
                        <td className="px-4 py-3.5 font-semibold text-slate-800 whitespace-nowrap">{entry.projectName}</td>
                        <td className="px-4 py-3.5 font-mono text-slate-600 whitespace-nowrap">{getAmt(lastMonthStr, false).toLocaleString("en-IN")}</td>
                        <td className="px-4 py-3.5 font-mono font-bold text-emerald-700 whitespace-nowrap">{getAmt(lastMonthStr, true).toLocaleString("en-IN")}</td>
                        <td className="px-4 py-3.5 font-mono text-slate-600 whitespace-nowrap">{getAmt(nextMonthStr, false).toLocaleString("en-IN")}</td>
                        <td className="px-4 py-3.5 font-mono font-bold text-emerald-700 whitespace-nowrap">{getAmt(nextMonthStr, true).toLocaleString("en-IN")}</td>
                        <td className="px-4 py-3.5 font-mono text-amber-700 font-bold whitespace-nowrap">{actualBillingYTD.toLocaleString("en-IN")}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <button 
                            onClick={() => openEdit(entry)} 
                            className={`flex items-center gap-1 text-xs font-bold ${canEdit ? 'text-indigo-600 hover:text-indigo-800' : 'text-slate-300 cursor-not-allowed'}`}
                            title={canEdit ? "Edit Data" : "You do not have edit rights"}
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Edit Data
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {editingEntry && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg border border-slate-200 overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="bg-white border-b border-slate-200 p-4 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Update Project: {editingEntry.projectName}</h3>
              <button onClick={() => setEditingEntry(null)} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleUpdate} className="p-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Opening Order (₹)</label>
                  <input type="number" value={editOpeningOrder} onChange={e => setEditOpeningOrder(e.target.value)} className="w-full px-3 py-2 border rounded" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Current Open Order (₹)</label>
                  <input type="number" value={editCurrentOpenOrder} onChange={e => setEditCurrentOpenOrder(e.target.value)} className="w-full px-3 py-2 border rounded" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded border">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{lastMonthStr} Budget (₹)</label>
                  <input type="number" value={editLMBudget} onChange={e => setEditLMBudget(e.target.value)} className="w-full px-3 py-2 border rounded" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{lastMonthStr} Actual (₹)</label>
                  <input type="number" value={editLMActual} onChange={e => setEditLMActual(e.target.value)} className="w-full px-3 py-2 border rounded" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded border">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{nextMonthStr} Budget (₹)</label>
                  <input type="number" value={editNMBudget} onChange={e => setEditNMBudget(e.target.value)} className="w-full px-3 py-2 border rounded" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{nextMonthStr} Actual (₹)</label>
                  <input type="number" value={editNMActual} onChange={e => setEditNMActual(e.target.value)} className="w-full px-3 py-2 border rounded" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingEntry(null)} className="px-3 py-1.5 bg-slate-200 font-bold rounded">Cancel</button>
                <button type="submit" className="px-3 py-1.5 bg-[#010073] text-white font-bold rounded">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState, useMemo, useEffect } from "react";
import { Search, X, RefreshCw } from "lucide-react";
import {
  getBillingCollections,
  PmgBillingCollectionEntry,
} from "../services/financeApi";

export default function FinanceProjectCollections() {
  const [entries, setEntries] = useState<PmgBillingCollectionEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(new Date().toLocaleTimeString());

  // Global filters
  const [projectSearch, setProjectSearch] = useState("");

  const loadData = async () => {
    setIsLoading(true);
    try {
      const res = await getBillingCollections();
      if (res.success && res.data) {
        setEntries(res.data);
      }
    } catch (err) {
      console.warn("Error loading collections data", err);
    } finally {
      setIsLoading(false);
      setLastRefresh(new Date().toLocaleTimeString());
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredEntries = useMemo(() => {
    return entries.filter((c) => {
      const q = projectSearch.toLowerCase();
      if (!q) return true;
      return (
        c.projectName.toLowerCase().includes(q) ||
        (c.projectId && c.projectId.toLowerCase().includes(q))
      );
    });
  }, [entries, projectSearch]);

  const totalActualCollections = filteredEntries.reduce((acc, p) => {
    const collectionMonths = p.months?.filter(m => m.metric === 'Collection') || [];
    return acc + collectionMonths.reduce((sum, m) => sum + m.amount, 0);
  }, 0);
  
  const totalActualBilling = filteredEntries.reduce((acc, p) => {
    const billingMonths = p.months?.filter(m => m.metric === 'Billing') || [];
    return acc + billingMonths.reduce((sum, m) => sum + m.amount, 0);
  }, 0);
  
  const totalRemainingCollect = Math.max(0, totalActualBilling - totalActualCollections);

  return (
    <div className="bg-slate-50 font-sans text-slate-800 min-h-screen flex flex-col">
      <header className="bg-white border-b border-slate-200 shadow-sm px-6 py-4 flex items-center justify-between">
        <h1 className="text-lg font-bold text-slate-900 tracking-wide">Project Collections</h1>
        <div className="flex items-center gap-3">
          <button
            onClick={loadData}
            title="Refresh from Database"
            className="flex items-center gap-1.5 text-slate-500 hover:text-[#010073] text-xs transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Refreshed {lastRefresh}</span>
          </button>
        </div>
      </header>

      {/* Global Filter Section */}
      <div className="bg-white px-6 py-3 border-b border-slate-200 flex flex-wrap items-center gap-4">
        <div className="relative w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={projectSearch}
            onChange={(e) => setProjectSearch(e.target.value)}
            placeholder="Search Project (Name or Code)…"
            className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#010073]"
          />
        </div>
        {projectSearch && (
          <button
            onClick={() => setProjectSearch("")}
            className="flex items-center gap-1 px-2 py-1 text-xs font-semibold text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded transition-colors border border-slate-200"
          >
            <X className="w-3 h-3" /> Clear Filters
          </button>
        )}
      </div>

      <main className="flex-1 p-6 lg:p-8 max-w-[1700px] mx-auto w-full space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 flex flex-col">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Actual Collections (YTD)</h3>
            <div className="text-2xl font-extrabold text-emerald-600">₹{totalActualCollections.toLocaleString("en-IN")}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 flex flex-col">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Remaining to Collect</h3>
            <div className="text-2xl font-extrabold text-amber-600">₹{totalRemainingCollect.toLocaleString("en-IN")}</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="px-4 py-3.5 text-[11px] font-bold uppercase text-left border-r border-slate-200">Project Code</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold uppercase text-left border-r border-slate-200">Project Name</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold uppercase text-left border-r border-slate-200">Total Billed (₹)</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold uppercase text-left border-r border-slate-200">Actual Collections (₹)</th>
                  <th className="px-4 py-3.5 text-[11px] font-bold uppercase text-left">Remaining to Collect (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredEntries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-slate-400 font-semibold">
                      No projects found.
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map((entry, idx) => {
                    const actualBilling = (entry.months?.filter(m => m.metric === 'Billing') || []).reduce((sum, m) => sum + m.amount, 0);
                    const actualCollections = (entry.months?.filter(m => m.metric === 'Collection') || []).reduce((sum, m) => sum + m.amount, 0);
                    const remainingCollect = Math.max(0, actualBilling - actualCollections);
                    return (
                      <tr key={entry.id} className={`hover:bg-blue-50/50 ${idx % 2 === 0 ? "bg-white" : "bg-slate-50/60"}`}>
                        <td className="px-4 py-3.5 font-mono font-bold text-[#010073] whitespace-nowrap">{entry.projectId || "—"}</td>
                        <td className="px-4 py-3.5 font-semibold text-slate-800 whitespace-nowrap">{entry.projectName}</td>
                        <td className="px-4 py-3.5 font-mono text-slate-900 whitespace-nowrap">{actualBilling.toLocaleString("en-IN")}</td>
                        <td className="px-4 py-3.5 font-mono text-emerald-700 whitespace-nowrap">{actualCollections.toLocaleString("en-IN")}</td>
                        <td className="px-4 py-3.5 font-mono text-amber-700 whitespace-nowrap">{remainingCollect.toLocaleString("en-IN")}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}

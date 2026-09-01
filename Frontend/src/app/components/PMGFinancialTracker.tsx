import { FormEvent, useEffect, useMemo, useState } from "react";
import { RightClickFlag } from "./ui/RightClickFlag";
import { getCurrentUser } from "../utils/auth";
import { BarChart3, CheckCircle2, Pencil, Plus, Save, Trash2, X } from "lucide-react";

const CRORE = 10_000_000;

const MONTHS = [
  { key: "2026-04", label: "Apr-26", isActual: false },
  { key: "2026-05", label: "May-26", isActual: false },
  { key: "2026-06", label: "Jun-26", isActual: true },
  { key: "2026-07", label: "Jul-26", isActual: false },
  { key: "2026-08", label: "Aug-26", isActual: false },
] as const;

type Metric = "Billing" | "Collection";
type TrackerStatus = "On Track" | "Attention" | "Blocked" | "At Risk" | "At risk";

interface TrackerMonth {
  id: string;
  metric: Metric;
  month: string;
  amount: number;
  isActual: boolean;
}

interface TrackerEntry {
  id: string;
  srNo: number;
  projectId?: string | null;
  projectName: string;
  location?: string | null;
  portfolio: string;
  openingOrder: number;
  currentOpenOrder: number;
  balanceAsOf?: string | null;
  status: TrackerStatus;
  months: TrackerMonth[];
}

interface PmgProjectOption {
  projectId: string;
  projectName: string;
}

interface EntryDraft {
  projectId: string;
  projectName: string;
  location: string;
  portfolio: string;
  openingOrderCr: string;
  currentOpenOrderCr: string;
  balanceAsOf: string;
  status: TrackerStatus;
}

const emptyDraft = (): EntryDraft => ({
  projectId: "",
  projectName: "",
  location: "",
  portfolio: "Design",
  openingOrderCr: "",
  currentOpenOrderCr: "",
  balanceAsOf: "",
  status: "On Track",
});

const toCrores = (amount: number) => amount / CRORE;

const formatCrores = (amount: number) => `₹ ${toCrores(amount).toFixed(2)} Cr`;

const toRupees = (crores: string) => {
  const parsed = Number(crores || 0);
  return Number.isFinite(parsed) ? parsed * CRORE : null;
};

const inputValue = (amount: number) => (amount ? toCrores(amount).toString() : "");

const statusStyle: Record<TrackerStatus, string> = {
  "On Track": "bg-emerald-100 text-emerald-700",
  Attention: "bg-amber-100 text-amber-700",
  Blocked: "bg-rose-100 text-rose-700",
  "At Risk": "bg-rose-100 text-rose-700",
  "At risk": "bg-rose-100 text-rose-700",
};

export default function PMGFinancialTracker() {
  const user = getCurrentUser();
  const currentUserDept = user?.department_id?.toLowerCase() || 'unknown';
  const isPmg = currentUserDept === 'pmg';
  const [entries, setEntries] = useState<TrackerEntry[]>([]);
  const [projectOptions, setProjectOptions] = useState<PmgProjectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TrackerEntry | null>(null);
  const [draft, setDraft] = useState<EntryDraft>(emptyDraft());
  const [saving, setSaving] = useState(false);

  const fetchEntries = async () => {
    try {
      const response = await fetch("/api/pmg/billing-collection", { credentials: "same-origin" });
      const data = await response.json();
      if (data.success && Array.isArray(data.entries)) {
        setEntries(data.entries);
      }
    } catch (error) {
      console.error("Unable to load PMG billing tracker:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchProjectOptions = async () => {
    setProjectsLoading(true);
    try {
      const response = await fetch("/api/pmg/projects", { credentials: "same-origin" });
      const data = await response.json();
      if (data.success && Array.isArray(data.projects)) {
        setProjectOptions(data.projects);
      }
    } catch (error) {
      console.error("Unable to load PMG projects for financial tracker:", error);
    } finally {
      setProjectsLoading(false);
    }
  };

  useEffect(() => {
    void fetchEntries();
    void fetchProjectOptions();
  }, []);

  const amountFor = (entry: TrackerEntry, metric: Metric, month: string) =>
    entry.months.find((item) => item.metric === metric && item.month === month)?.amount || 0;

  const totals = useMemo(() => {
    const billing = entries.reduce(
      (sum, entry) => sum + MONTHS.reduce((monthSum, month) => monthSum + amountFor(entry, "Billing", month.key), 0),
      0,
    );
    const collection = entries.reduce(
      (sum, entry) => sum + MONTHS.reduce((monthSum, month) => monthSum + amountFor(entry, "Collection", month.key), 0),
      0,
    );
    const currentOpenOrder = entries.reduce((sum, entry) => sum + entry.currentOpenOrder, 0);
    return { billing, collection, currentOpenOrder };
  }, [entries]);

  const portfolios = useMemo(
    () => [...new Set(entries.map((entry) => entry.portfolio || "Design"))],
    [entries],
  );

  const openNewEntry = () => {
    setEditingEntry(null);
    setDraft(emptyDraft());
    void fetchProjectOptions();
    setIsModalOpen(true);
  };

  const openEditEntry = (entry: TrackerEntry) => {
    setEditingEntry(entry);
    setDraft({
      projectId: entry.projectId || "",
      projectName: entry.projectName,
      location: entry.location || "",
      portfolio: entry.portfolio || "Design",
      openingOrderCr: inputValue(entry.openingOrder),
      currentOpenOrderCr: inputValue(entry.currentOpenOrder),
      balanceAsOf: entry.balanceAsOf || "",
      status: entry.status || "On Track",
    });
    void fetchProjectOptions();
    setIsModalOpen(true);
  };

  const selectExistingProject = (projectId: string) => {
    const selectedProject = projectOptions.find((project) => project.projectId === projectId);
    setDraft((current) => ({
      ...current,
      projectId: selectedProject?.projectId || "",
      projectName: selectedProject?.projectName || "",
    }));
  };

  const saveEntry = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.projectId || !draft.projectName.trim()) {
      alert("Select a project from the PMG project list.");
      return;
    }

    const openingOrder = toRupees(draft.openingOrderCr);
    const currentOpenOrder = toRupees(draft.currentOpenOrderCr);
    if (openingOrder === null || currentOpenOrder === null) {
      alert("Use a valid amount in crores.");
      return;
    }

    const payload = {
      projectId: draft.projectId.trim(),
      projectName: draft.projectName.trim(),
      location: draft.location.trim(),
      portfolio: draft.portfolio.trim() || "Design",
      openingOrder,
      currentOpenOrder,
      balanceAsOf: draft.balanceAsOf,
      status: draft.status,
    };

    setSaving(true);
    try {
      const response = await fetch(
        editingEntry ? `/api/pmg/billing-collection/${editingEntry.id}` : "/api/pmg/billing-collection",
        {
          method: editingEntry ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(payload),
        },
      );
      const data = await response.json();
      if (!data.success || !data.entry) throw new Error(data.error || "Unable to save project");

      setEntries((current) =>
        editingEntry
          ? current.map((entry) => (entry.id === editingEntry.id ? data.entry : entry))
          : [...current, data.entry],
      );
      setIsModalOpen(false);
    } catch (error) {
      console.error("Unable to save tracker project:", error);
      alert("The tracker project could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const saveMonthlyAmount = async (entry: TrackerEntry, metric: Metric, month: string, value: string, isActual: boolean) => {
    const crores = Number(value || 0);
    if (!Number.isFinite(crores)) {
      alert("Use a valid amount in crores.");
      return;
    }

    const amount = crores * CRORE;
    try {
      const response = await fetch(`/api/pmg/billing-collection/${entry.id}/months`, { method: "POST",
        headers: { "Content-Type": "application/json" },

        body: JSON.stringify({ metric, month, amount, isActual }),
      });
      const data = await response.json();
      if (!data.success || !data.month) throw new Error(data.error || "Unable to save amount");

      setEntries((current) =>
        current.map((currentEntry) => {
          if (currentEntry.id !== entry.id) return currentEntry;
          const withoutSavedMonth = currentEntry.months.filter(
            (item) => !(item.metric === metric && item.month === month),
          );
          return { ...currentEntry, months: [...withoutSavedMonth, data.month] };
        }),
      );
    } catch (error) {
      console.error("Unable to save tracker amount:", error);
      alert("The amount could not be saved. Please try again.");
    }
  };

  const deleteEntry = async (entry: TrackerEntry) => {
    if (!window.confirm(`Remove ${entry.projectName} from the financial tracker?`)) return;
    try {
      const response = await fetch(`/api/pmg/billing-collection/${entry.id}`, { method: "DELETE", credentials: "same-origin" });
      const data = await response.json();
      if (!data.success) throw new Error(data.error || "Unable to delete project");
      setEntries((current) => current.filter((item) => item.id !== entry.id));
    } catch (error) {
      console.error("Unable to delete tracker project:", error);
      alert("The tracker project could not be removed. Please try again.");
    }
  };

  const renderAmountInput = (entry: TrackerEntry, metric: Metric, month: (typeof MONTHS)[number]) => (
    <input
      key={`${entry.id}-${metric}-${month.key}-${amountFor(entry, metric, month.key)}`}
      type="number"
      min="0"
      step="0.01"
      defaultValue={inputValue(amountFor(entry, metric, month.key))}
      onBlur={(event) => saveMonthlyAmount(entry, metric, month.key, event.target.value, month.isActual)}
      className={`w-20 rounded-lg border px-2 py-1.5 text-right font-mono text-xs font-bold outline-none transition focus:ring-2 focus:ring-primary/20 ${
        month.isActual ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-border bg-card text-foreground"
      }`}
      aria-label={`${entry.projectName} ${metric} ${month.label} amount in crores`}
    />
  );

  const renderPortfolio = (portfolio: string) => {
    const portfolioEntries = entries.filter((entry) => (entry.portfolio || "Design") === portfolio);
    const portfolioTotals = (metric: Metric, month: string) =>
      portfolioEntries.reduce((sum, entry) => sum + amountFor(entry, metric, month), 0);

    return (
      <section key={portfolio} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wide text-foreground">{portfolio} Portfolio</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">Values are entered and displayed in ₹ Cr; zero values remain blank, matching the workbook.</p>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-primary">{portfolioEntries.length} projects</span>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-[1500px] w-full border-collapse text-left text-xs">
            <thead className="bg-primary text-primary-foreground">
              <tr className="uppercase tracking-wider">
                <th rowSpan={2} className="border-r border-card/20 px-3 py-3">Project</th>
                <th rowSpan={2} className="border-r border-card/20 px-3 py-3">Location</th>
                <th rowSpan={2} className="border-r border-card/20 px-3 py-3 text-right">Opening Order</th>
                <th colSpan={MONTHS.length} className="border-r border-card/20 px-3 py-2 text-center">Billing</th>
                <th colSpan={MONTHS.length} className="border-r border-card/20 px-3 py-2 text-center">Collection</th>
                <th rowSpan={2} className="border-r border-card/20 px-3 py-3 text-right">Current Open Order</th>
                <th rowSpan={2} className="border-r border-card/20 px-3 py-3">Status</th>
                <th rowSpan={2} className="px-3 py-3 text-right">Actions</th>
              </tr>
              <tr className="border-t border-card/20">
                {MONTHS.map((month) => (
                  <th key={`billing-${month.key}`} className="min-w-24 border-r border-card/20 px-2 py-2 text-center">
                    {month.label}{month.isActual && <span className="ml-1 text-caption text-emerald-200">ACTUAL</span>}
                  </th>
                ))}
                {MONTHS.map((month) => (
                  <th key={`collection-${month.key}`} className="min-w-24 border-r border-card/20 px-2 py-2 text-center">
                    {month.label}{month.isActual && <span className="ml-1 text-caption text-emerald-200">ACTUAL</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {portfolioEntries.map((entry, index) => (
                <tr key={entry.id} className="hover:bg-blue-50/30">
                  <td className="px-3 py-3 font-bold text-foreground">
                    <span className="mr-2 font-mono text-caption text-muted-foreground/70">{index + 1}</span>{entry.projectName}
                    {entry.projectId && <span className="mt-0.5 block font-mono text-caption text-primary">{entry.projectId}</span>}
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">{entry.location || "—"}</td>
                  <td className="px-3 py-3 text-right font-mono font-bold text-foreground">{formatCrores(entry.openingOrder)}</td>
                  {MONTHS.map((month) => <td key={`billing-${entry.id}-${month.key}`} className="px-2 py-2 text-center">{renderAmountInput(entry, "Billing", month)}</td>)}
                  {MONTHS.map((month) => <td key={`collection-${entry.id}-${month.key}`} className="px-2 py-2 text-center">{renderAmountInput(entry, "Collection", month)}</td>)}
                  <td className="px-3 py-3 text-right font-mono font-bold text-primary">
                    {formatCrores(entry.currentOpenOrder)}
                    {entry.balanceAsOf && <span className="mt-0.5 block text-caption font-medium text-muted-foreground/70">as of {entry.balanceAsOf}</span>}
                  </td>
                  <td className="px-3 py-3"><span className={`rounded-full px-2.5 py-1 text-caption font-bold ${statusStyle[entry.status] || statusStyle["On Track"]}`}>{entry.status}</span></td>
                  <td className="px-3 py-3 text-right">
                    {!isPmg && <button onClick={() => openEditEntry(entry)} className="mr-1 rounded p-1 text-muted-foreground/70 hover:bg-blue-50 hover:text-blue-700" aria-label={`Edit ${entry.projectName}`}><Pencil className="h-4 w-4" /></button>}
                    {!isPmg && <button onClick={() => deleteEntry(entry)} className="rounded p-1 text-muted-foreground/70 hover:bg-rose-50 hover:text-rose-700" aria-label={`Delete ${entry.projectName}`}><Trash2 className="h-4 w-4" /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-primary bg-blue-50/60 font-black text-primary">
              <tr>
                <td colSpan={3} className="px-3 py-3 text-right uppercase tracking-wide">Total Amount</td>
                {MONTHS.map((month) => <td key={`billing-total-${month.key}`} className="px-2 py-3 text-center font-mono">{formatCrores(portfolioTotals("Billing", month.key))}</td>)}
                {MONTHS.map((month) => <td key={`collection-total-${month.key}`} className="px-2 py-3 text-center font-mono">{formatCrores(portfolioTotals("Collection", month.key))}</td>)}
                <td className="px-3 py-3 text-right font-mono">{formatCrores(portfolioEntries.reduce((sum, entry) => sum + entry.currentOpenOrder, 0))}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <h2 className="flex items-center gap-2 text-base font-black uppercase tracking-wide text-foreground"><BarChart3 className="h-5 w-5 text-primary" /> Billing & Collection Tracker</h2>
            <p className="mt-1 max-w-3xl text-xs text-muted-foreground">Excel-equivalent PMG tracker. Billing and collection values are stored in INR and automatically converted to crores for reporting.</p>
          </div>
          <button onClick={openNewEntry} className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow-sm transition hover:bg-primary/90"><Plus className="h-4 w-4" /> Add Project</button>
        </div>
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-blue-100 bg-blue-50 p-4"><p className="text-caption font-bold uppercase tracking-wider text-blue-700">Billing projection</p><p className="mt-1 text-xl font-black text-primary">{formatCrores(totals.billing)}</p></div>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4"><p className="text-caption font-bold uppercase tracking-wider text-emerald-700">Collection projection</p><p className="mt-1 text-xl font-black text-emerald-700">{formatCrores(totals.collection)}</p></div>
          <div className="rounded-xl border border-amber-100 bg-amber-50 p-4"><p className="text-caption font-bold uppercase tracking-wider text-amber-700">Current open order</p><p className="mt-1 text-xl font-black text-amber-800">{formatCrores(totals.currentOpenOrder)}</p></div>
        </div>
      </section>

      {loading ? (
        <div className="rounded-2xl border border-border bg-card px-6 py-12 text-center text-sm font-medium text-muted-foreground">Loading financial tracker…</div>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-14 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-primary" />
          <h3 className="mt-3 text-sm font-black uppercase tracking-wide text-foreground">Ready for your workbook data</h3>
          <p className="mx-auto mt-1 max-w-lg text-xs text-muted-foreground">Add each project once, then fill in its monthly Billing and Collection values in crores. Portfolio totals and grand reporting update automatically.</p>
          <button onClick={openNewEntry} className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground"><Plus className="h-4 w-4" /> Add first project</button>
        </div>
      ) : (
        <div className="space-y-6">{portfolios.map(renderPortfolio)}</div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between bg-primary p-5 text-primary-foreground"><h3 className="text-base font-bold">{editingEntry ? "Edit Financial Tracker Project" : "Add Financial Tracker Project"}</h3><button onClick={() => setIsModalOpen(false)} className="rounded p-1 hover:bg-card/10" aria-label="Close"><X className="h-5 w-5" /></button></div>
            <form onSubmit={saveEntry} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="text-xs font-bold text-foreground md:col-span-2">Existing PMG Project<select value={draft.projectId} onChange={(event) => selectExistingProject(event.target.value)} disabled={projectsLoading} className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-wait disabled:bg-muted"><option value="">{projectsLoading ? "Loading PMG projects…" : "Select a project created in PMG"}</option>{draft.projectId && !projectOptions.some((project) => project.projectId === draft.projectId) && <option value={draft.projectId}>{draft.projectId} — {draft.projectName} (not in current PMG list)</option>}{projectOptions.map((project) => <option key={project.projectId} value={project.projectId}>{project.projectId} — {project.projectName}</option>)}</select><span className="mt-1 block font-normal text-muted-foreground">Project ID and name are taken directly from PMG Create Project.</span></label>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="text-xs font-bold text-foreground">Project ID<input value={draft.projectId} readOnly className="mt-1.5 w-full cursor-not-allowed rounded-xl border border-border bg-muted px-3 py-2.5 text-sm font-medium text-muted-foreground outline-none" /></label>
                <label className="text-xs font-bold text-foreground">Portfolio<input value={draft.portfolio} onChange={(event) => setDraft({ ...draft, portfolio: event.target.value })} className="mt-1.5 w-full rounded-xl border border-border px-3 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20" placeholder="Design or Guyana" required /></label>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="text-xs font-bold text-foreground">Project Name<input value={draft.projectName} readOnly className="mt-1.5 w-full cursor-not-allowed rounded-xl border border-border bg-muted px-3 py-2.5 text-sm font-medium text-muted-foreground outline-none" required /></label>
                <label className="text-xs font-bold text-foreground">Location<input value={draft.location} onChange={(event) => setDraft({ ...draft, location: event.target.value })} className="mt-1.5 w-full rounded-xl border border-border px-3 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20" /></label>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="text-xs font-bold text-foreground">Opening Order (₹ Cr)<input type="number" min="0" step="0.01" value={draft.openingOrderCr} onChange={(event) => setDraft({ ...draft, openingOrderCr: event.target.value })} className="mt-1.5 w-full rounded-xl border border-border px-3 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20" /></label>
                <label className="text-xs font-bold text-foreground">Current Open Order (₹ Cr)<input type="number" min="0" step="0.01" value={draft.currentOpenOrderCr} onChange={(event) => setDraft({ ...draft, currentOpenOrderCr: event.target.value })} className="mt-1.5 w-full rounded-xl border border-border px-3 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20" /></label>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="text-xs font-bold text-foreground">Balance As Of<input type="date" value={draft.balanceAsOf} onChange={(event) => setDraft({ ...draft, balanceAsOf: event.target.value })} className="mt-1.5 w-full rounded-xl border border-border px-3 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20" /></label>
                <label className="text-xs font-bold text-foreground">Status<select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as TrackerStatus })} className="mt-1.5 w-full rounded-xl border border-border px-3 py-2.5 text-sm font-bold outline-none focus:ring-2 focus:ring-primary/20"><option>On Track</option><option>Attention</option><option>Blocked</option><option>At risk</option></select></label>
              </div>
              <div className="flex justify-end gap-3 border-t border-border pt-4"><button type="button" onClick={() => setIsModalOpen(false)} className="rounded-xl px-4 py-2 text-xs font-bold text-muted-foreground hover:bg-muted">Cancel</button><button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground disabled:opacity-60"><Save className="h-4 w-4" />{saving ? "Saving…" : editingEntry ? "Save Changes" : "Create Project"}</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

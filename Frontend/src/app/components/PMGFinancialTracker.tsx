import { FormEvent, useEffect, useMemo, useState } from "react";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "./ui/table";
import { getCurrentUser } from "../utils/auth";
import { BarChart3, CheckCircle2, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { Card, CardContent } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { DatePicker } from "./ui/date-picker";
import { Badge } from "./ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

import { askConfirm } from "./ui/confirm-dialog";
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

const statusBadge: Record<TrackerStatus, "success" | "warning" | "critical"> = {
  "On Track": "success",
  Attention: "warning",
  Blocked: "critical",
  "At Risk": "critical",
  "At risk": "critical",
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
    setProjectsLoading((v) => v);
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
    if (!(await askConfirm(`Remove ${entry.projectName} from the financial tracker?`))) return;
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
      className={`w-20 rounded-field border px-2 py-1.5 text-right font-mono text-caption font-semibold outline-none transition focus:ring-2 focus:ring-primary/20 ${
        month.isActual ? "border-good/40 bg-good-soft text-good" : "border-border bg-card text-foreground"
      }`}
      aria-label={`${entry.projectName} ${metric} ${month.label} amount in crores`}
    />
  );

  const renderPortfolio = (portfolio: string) => {
    const portfolioEntries = entries.filter((entry) => (entry.portfolio || "Design") === portfolio);
    const portfolioTotals = (metric: Metric, month: string) =>
      portfolioEntries.reduce((sum, entry) => sum + amountFor(entry, metric, month), 0);

    return (
      <section key={portfolio} className="overflow-hidden rounded-card border border-border bg-card shadow-flat">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="text-overline text-foreground">{portfolio} Portfolio</h3>
            <p className="mt-0.5 text-caption text-muted-foreground">Values are entered and displayed in ₹ Cr; zero values remain blank, matching the workbook.</p>
          </div>
          <Badge variant="secondary">{portfolioEntries.length} projects</Badge>
        </div>
        <div className="overflow-x-auto min-w-0">
          <Table className="min-w-[1500px] w-full border-collapse text-left text-caption">
            <TableHeader>
              <TableRow className="uppercase tracking-wider">
                <TableHead rowSpan={2} className="border-r border-border px-3 py-3">Project</TableHead>
                <TableHead rowSpan={2} className="border-r border-border px-3 py-3">Location</TableHead>
                <TableHead rowSpan={2} className="border-r border-border px-3 py-3 text-right">Opening Order</TableHead>
                <TableHead colSpan={MONTHS.length} className="border-r border-border px-3 py-2 text-center">Billing</TableHead>
                <TableHead colSpan={MONTHS.length} className="border-r border-border px-3 py-2 text-center">Collection</TableHead>
                <TableHead rowSpan={2} className="border-r border-border px-3 py-3 text-right">Current Open Order</TableHead>
                <TableHead rowSpan={2} className="border-r border-border px-3 py-3">Status</TableHead>
                <TableHead rowSpan={2} className="px-3 py-3 text-right">Actions</TableHead>
              </TableRow>
              <TableRow className="border-t border-border">
                {MONTHS.map((month) => (
                  <TableHead key={`billing-${month.key}`} className="min-w-24 border-r border-border px-2 py-2 text-center">
                    {month.label}{month.isActual && <span className="ml-1 text-caption text-good">ACTUAL</span>}
                  </TableHead>
                ))}
                {MONTHS.map((month) => (
                  <TableHead key={`collection-${month.key}`} className="min-w-24 border-r border-border px-2 py-2 text-center">
                    {month.label}{month.isActual && <span className="ml-1 text-caption text-good">ACTUAL</span>}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {portfolioEntries.map((entry, index) => (
                <TableRow key={entry.id} className="hover:bg-muted/40">
                  <TableCell className="px-3 py-3 font-semibold text-foreground">
                    <span className="mr-2 font-mono text-caption text-muted-foreground/70">{index + 1}</span>{entry.projectName}
                    {entry.projectId && <span className="mt-0.5 block font-mono text-caption text-primary">{entry.projectId}</span>}
                  </TableCell>
                  <TableCell className="px-3 py-3 text-muted-foreground">{entry.location || "-"}</TableCell>
                  <TableCell className="px-3 py-3 text-right font-mono font-semibold text-foreground">{formatCrores(entry.openingOrder)}</TableCell>
                  {MONTHS.map((month) => <TableCell key={`billing-${entry.id}-${month.key}`} className="px-2 py-2 text-center">{renderAmountInput(entry, "Billing", month)}</TableCell>)}
                  {MONTHS.map((month) => <TableCell key={`collection-${entry.id}-${month.key}`} className="px-2 py-2 text-center">{renderAmountInput(entry, "Collection", month)}</TableCell>)}
                  <TableCell className="px-3 py-3 text-right font-mono font-semibold text-primary">
                    {formatCrores(entry.currentOpenOrder)}
                    {entry.balanceAsOf && <span className="mt-0.5 block text-caption font-medium text-muted-foreground/70">as of {entry.balanceAsOf}</span>}
                  </TableCell>
                  <TableCell className="px-3 py-3"><Badge variant={statusBadge[entry.status] || statusBadge["On Track"]}>{entry.status}</Badge></TableCell>
                  <TableCell className="px-3 py-3 text-right">
                    {!isPmg && <button onClick={() => openEditEntry(entry)} className="mr-1 rounded-field p-1 text-muted-foreground/70 hover:bg-muted hover:text-primary" aria-label={`Edit ${entry.projectName}`}><Pencil className="h-4 w-4" /></button>}
                    {!isPmg && <button onClick={() => deleteEntry(entry)} className="rounded-field p-1 text-muted-foreground/70 hover:bg-crit-soft hover:text-crit" aria-label={`Delete ${entry.projectName}`}><Trash2 className="h-4 w-4" /></button>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter className="border-t-2 border-primary bg-muted/60 font-semibold text-primary">
              <TableRow>
                <TableCell colSpan={3} className="px-3 py-3 text-right uppercase tracking-wide">Total Amount</TableCell>
                {MONTHS.map((month) => <TableCell key={`billing-total-${month.key}`} className="px-2 py-3 text-center font-mono">{formatCrores(portfolioTotals("Billing", month.key))}</TableCell>)}
                {MONTHS.map((month) => <TableCell key={`collection-total-${month.key}`} className="px-2 py-3 text-center font-mono">{formatCrores(portfolioTotals("Collection", month.key))}</TableCell>)}
                <TableCell className="px-3 py-3 text-right font-mono">{formatCrores(portfolioEntries.reduce((sum, entry) => sum + entry.currentOpenOrder, 0))}</TableCell>
                <TableCell colSpan={2} />
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col justify-between gap-4 @md:flex-row @md:items-start">
            <div>
              <h2 className="flex items-center gap-2 text-section text-foreground"><BarChart3 className="h-5 w-5 text-primary" /> Billing &amp; Collection Tracker</h2>
              <p className="mt-1 max-w-3xl text-caption text-muted-foreground">Excel-equivalent PMG tracker. Billing and collection values are stored in INR and automatically converted to crores for reporting.</p>
            </div>
            <Button onClick={openNewEntry} className="shrink-0"><Plus className="h-4 w-4" /> Add Project</Button>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-3 @lg:grid-cols-3">
            <div className="rounded-card border border-primary/20 bg-primary/5 p-4"><p className="text-overline text-primary">Billing projection</p><p className="mt-1 text-metric text-primary">{formatCrores(totals.billing)}</p></div>
            <div className="rounded-card border border-good/20 bg-good-soft p-4"><p className="text-overline text-good">Collection projection</p><p className="mt-1 text-metric text-good">{formatCrores(totals.collection)}</p></div>
            <div className="rounded-card border border-warn/20 bg-warn-soft p-4"><p className="text-overline text-warn">Current open order</p><p className="mt-1 text-metric text-warn">{formatCrores(totals.currentOpenOrder)}</p></div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="rounded-card border border-border bg-card px-6 py-12 text-center text-body font-medium text-muted-foreground">Loading financial tracker...</div>
      ) : entries.length === 0 ? (
        <div className="rounded-card border border-dashed border-border bg-card px-6 py-14 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-primary" />
          <h3 className="mt-3 text-section text-foreground">Ready for your workbook data</h3>
          <p className="mx-auto mt-1 max-w-lg text-caption text-muted-foreground">Add each project once, then fill in its monthly Billing and Collection values in crores. Portfolio totals and grand reporting update automatically.</p>
          <Button onClick={openNewEntry} className="mt-4"><Plus className="h-4 w-4" /> Add first project</Button>
        </div>
      ) : (
        <div className="space-y-6">{portfolios.map(renderPortfolio)}</div>
      )}

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingEntry ? "Edit Financial Tracker Project" : "Add Financial Tracker Project"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveEntry} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2">
              <label className="text-label text-foreground @lg:col-span-2">
                Existing PMG Project
                <Select value={draft.projectId} onValueChange={selectExistingProject} disabled={projectsLoading}>
                  <SelectTrigger className="mt-1.5 w-full">
                    <SelectValue placeholder={projectsLoading ? "Loading PMG projects..." : "Select a project created in PMG"} />
                  </SelectTrigger>
                  <SelectContent>
                    {draft.projectId && !projectOptions.some((project) => project.projectId === draft.projectId) && (
                      <SelectItem value={draft.projectId}>{draft.projectId} - {draft.projectName} (not in current PMG list)</SelectItem>
                    )}
                    {projectOptions.map((project) => (
                      <SelectItem key={project.projectId} value={project.projectId}>{project.projectId} - {project.projectName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <span className="mt-1 block font-normal text-muted-foreground">Project ID and name are taken directly from PMG Create Project.</span>
              </label>
            </div>
            <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2">
              <label className="text-label text-foreground">Project ID<Input value={draft.projectId} readOnly className="mt-1.5 cursor-not-allowed bg-muted text-muted-foreground" /></label>
              <label className="text-label text-foreground">Portfolio<Input value={draft.portfolio} onChange={(event) => setDraft({ ...draft, portfolio: event.target.value })} className="mt-1.5" placeholder="Design or Guyana" required /></label>
            </div>
            <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2">
              <label className="text-label text-foreground">Project Name<Input value={draft.projectName} readOnly className="mt-1.5 cursor-not-allowed bg-muted text-muted-foreground" required /></label>
              <label className="text-label text-foreground">Location<Input value={draft.location} onChange={(event) => setDraft({ ...draft, location: event.target.value })} className="mt-1.5" /></label>
            </div>
            <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2">
              <label className="text-label text-foreground">Opening Order (₹ Cr)<Input type="number" min="0" step="0.01" value={draft.openingOrderCr} onChange={(event) => setDraft({ ...draft, openingOrderCr: event.target.value })} className="mt-1.5" /></label>
              <label className="text-label text-foreground">Current Open Order (₹ Cr)<Input type="number" min="0" step="0.01" value={draft.currentOpenOrderCr} onChange={(event) => setDraft({ ...draft, currentOpenOrderCr: event.target.value })} className="mt-1.5" /></label>
            </div>
            <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2">
              <label className="text-label text-foreground">Balance As Of<DatePicker value={draft.balanceAsOf || null} onChange={(v) => setDraft({ ...draft, balanceAsOf: v ?? "" })} className="mt-1.5 w-full" /></label>
              <label className="text-label text-foreground">
                Status
                <Select value={draft.status} onValueChange={(v) => setDraft({ ...draft, status: v as TrackerStatus })}>
                  <SelectTrigger className="mt-1.5 w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="On Track">On Track</SelectItem>
                    <SelectItem value="Attention">Attention</SelectItem>
                    <SelectItem value="Blocked">Blocked</SelectItem>
                    <SelectItem value="At risk">At risk</SelectItem>
                  </SelectContent>
                </Select>
              </label>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}><Save className="h-4 w-4" />{saving ? "Saving..." : editingEntry ? "Save Changes" : "Create Project"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

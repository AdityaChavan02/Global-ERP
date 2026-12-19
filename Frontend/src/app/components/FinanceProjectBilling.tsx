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
import ReminderButton from "./reminders/ReminderButton";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";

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

  const loadData = async (silent = false) => {
    if (!silent) setIsLoading((v) => v);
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
      await loadData(true); // silent refresh to get fresh months, keep the table on screen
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

  const totalLMActual = filteredEntries.reduce((acc, p) => acc + (p.months?.find(m => m.metric === 'Billing' && m.month === lastMonthStr && m.isActual)?.amount || 0), 0);
  const totalNMBudget = filteredEntries.reduce((acc, p) => acc + (p.months?.find(m => m.metric === 'Billing' && m.month === nextMonthStr && !m.isActual)?.amount || 0), 0);

  return (
    <div className="text-foreground min-h-full flex flex-col">
      <header className="bg-card border-b border-border px-gutter py-4 flex items-center justify-between">
        <h1 className="text-page-title text-foreground">Project Billing</h1>
        <div className="flex items-center gap-3">
          {canAddRecord && (
            <Button size="sm" onClick={() => setShowAddModal(true)}>
              <Plus className="w-3.5 h-3.5" /> Add Billing Record
            </Button>
          )}
          <button onClick={() => loadData()} className="flex items-center gap-1.5 text-muted-foreground hover:text-primary text-caption transition-fast">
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
          onSaved={() => loadData(true)}
        />
      )}

      <div className="bg-card px-gutter py-3 border-b border-border flex flex-wrap items-center gap-4">
        <div className="relative w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            type="text" value={projectSearch} onChange={(e) => setProjectSearch(e.target.value)}
            placeholder="Search Project (Name or Code)..."
            className="pl-9 h-9"
          />
        </div>
        {projectSearch && (
          <Button variant="secondary" size="sm" onClick={() => setProjectSearch("")}>
            <X className="w-3 h-3" /> Clear Filters
          </Button>
        )}
      </div>

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-8 max-w-[1600px] mx-auto w-full space-y-6">

        <div className="grid grid-cols-1 @lg:grid-cols-3 gap-6">
          {[
            { label: `Total ${lastMonthStr} Actual`, value: totalLMActual, tone: "text-primary" },
            { label: `Total ${nextMonthStr} Budget`, value: totalNMBudget, tone: "text-primary" },
            { label: "Total Actual Billing (YTD)", value: totalActualBillingYTD, tone: "text-good" },
          ].map((kpi, i) => (
            <Card key={kpi.label} className="p-6 gap-2 animate-in-rise" style={{ "--i": i } as React.CSSProperties}>
              <span className="text-overline">{kpi.label}</span>
              <span className={`text-metric ${kpi.tone}`}>₹{kpi.value.toLocaleString("en-IN")}</span>
            </Card>
          ))}
        </div>

        <Card className="p-0 gap-0 overflow-hidden shadow-raised animate-in-rise" style={{ "--i": 3 } as React.CSSProperties}>
          <div className="overflow-x-auto min-w-0">
            <Table className="text-caption">
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="text-overline">Project Code</TableHead>
                  <TableHead className="text-overline">Project Name</TableHead>
                  <TableHead className="text-overline">{lastMonthStr} Budget (₹)</TableHead>
                  <TableHead className="text-overline">{lastMonthStr} Actual (₹)</TableHead>
                  <TableHead className="text-overline">{nextMonthStr} Budget (₹)</TableHead>
                  <TableHead className="text-overline">{nextMonthStr} Actual (₹)</TableHead>
                  <TableHead className="text-overline">Actual Billing (YTD)</TableHead>
                  <TableHead className="text-overline">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEntries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-12 text-center text-muted-foreground text-label">No projects found.</TableCell>
                  </TableRow>
                ) : (
                  filteredEntries.map((entry) => {
                    const getAmt = (month: string, isActual: boolean) =>
                      entry.months?.find(m => m.metric === 'Billing' && m.month === month && m.isActual === isActual)?.amount || 0;

                    const actualBillingYTD = (entry.months?.filter(m => m.metric === 'Billing' && m.isActual) || []).reduce((sum, m) => sum + m.amount, 0);
                    const canEdit = checkCanEdit(entry.projectId);

                    return (
                      <TableRow key={entry.id}>
                        <TableCell className="font-mono font-semibold text-primary whitespace-nowrap">{entry.projectId || "-"}</TableCell>
                        <TableCell className="font-semibold text-foreground whitespace-nowrap">{entry.projectName}</TableCell>
                        <TableCell className="tabular text-muted-foreground whitespace-nowrap">{getAmt(lastMonthStr, false).toLocaleString("en-IN")}</TableCell>
                        <TableCell className="tabular font-semibold text-good whitespace-nowrap">{getAmt(lastMonthStr, true).toLocaleString("en-IN")}</TableCell>
                        <TableCell className="tabular text-muted-foreground whitespace-nowrap">{getAmt(nextMonthStr, false).toLocaleString("en-IN")}</TableCell>
                        <TableCell className="tabular font-semibold text-good whitespace-nowrap">{getAmt(nextMonthStr, true).toLocaleString("en-IN")}</TableCell>
                        <TableCell className="tabular font-semibold text-warn whitespace-nowrap">{actualBillingYTD.toLocaleString("en-IN")}</TableCell>
                        <TableCell className="whitespace-nowrap space-x-2 flex items-center">
                          <ReminderButton entityType="ProjectBilling" entityId={entry.id} title={`Billing for ${entry.projectName}`} />
                          <button
                            onClick={() => openEdit(entry)}
                            className={`flex items-center gap-1 text-label transition-fast ${canEdit ? 'text-primary hover:opacity-80' : 'text-muted-foreground/50 cursor-not-allowed'}`}
                            title={canEdit ? "Edit Data" : "You do not have edit rights"}
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Edit Data
                          </button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      </main>

      <Dialog open={!!editingEntry} onOpenChange={(o) => { if (!o) setEditingEntry(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-section">Update Project: {editingEntry?.projectName}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-label">Opening Order (₹)</Label>
                <Input type="number" className="tabular" value={editOpeningOrder} onChange={e => setEditOpeningOrder(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-label">Current Open Order (₹)</Label>
                <Input type="number" className="tabular" value={editCurrentOpenOrder} onChange={e => setEditCurrentOpenOrder(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 bg-muted/50 p-3 rounded-field border border-border">
              <div className="space-y-1.5">
                <Label className="text-label">{lastMonthStr} Budget (₹)</Label>
                <Input type="number" className="tabular" value={editLMBudget} onChange={e => setEditLMBudget(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-label">{lastMonthStr} Actual (₹)</Label>
                <Input type="number" className="tabular" value={editLMActual} onChange={e => setEditLMActual(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 bg-muted/50 p-3 rounded-field border border-border">
              <div className="space-y-1.5">
                <Label className="text-label">{nextMonthStr} Budget (₹)</Label>
                <Input type="number" className="tabular" value={editNMBudget} onChange={e => setEditNMBudget(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-label">{nextMonthStr} Actual (₹)</Label>
                <Input type="number" className="tabular" value={editNMActual} onChange={e => setEditNMActual(e.target.value)} />
              </div>
            </div>
            <DialogFooter className="gap-2 @md:gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditingEntry(null)}>Cancel</Button>
              <Button type="submit">Save Changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

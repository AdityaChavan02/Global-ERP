import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { hrmsApi, SalaryStructure } from "../../services/hrmsApi";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

// HR/Admin-only screen: view an employee's salary structure history and
// revise their CTC. Server-side RBAC (requireRole(HR, ADMIN) on the POST)
// is the real enforcement. This page assumes an HR/Admin user got here.
export default function EmployeeSalaryDetail() {
  const { empNo } = useParams<{ empNo: string }>();
  const [current, setCurrent] = useState<SalaryStructure | null>(null);
  const [history, setHistory] = useState<SalaryStructure[]>([]);
  const [loading, setLoading] = useState(true);
  const [ctcInput, setCtcInput] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!empNo) return;
    setLoading(true);
    setError(null);
    try {
      const [currentRes, historyRes] = await Promise.all([
        hrmsApi.getSalaryStructure(empNo).catch(() => ({ data: null })),
        hrmsApi.getSalaryStructure(empNo, true).catch(() => ({ data: [] })),
      ]);
      setCurrent((currentRes.data as SalaryStructure) ?? null);
      setHistory((historyRes.data as SalaryStructure[]) ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empNo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empNo) return;
    const ctcAnnual = Number(ctcInput);
    if (!ctcAnnual || ctcAnnual <= 0) {
      setError("Enter a valid CTC amount.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await hrmsApi.reviseSalaryStructure(empNo, ctcAnnual, reason || undefined);
      setCtcInput("");
      setReason("");
      await load();
    } catch (e: any) {
      setError(e?.message ?? "Failed to save salary structure.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageContainer title={`Salary Structure: ${empNo}`}>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-5xl">
        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="text-sm font-semibold text-foreground mb-4">
              {current ? "Revise CTC" : "Set Initial CTC"}
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">Annual CTC (₹)</label>
                <Input
                  type="number"
                  min={1}
                  value={ctcInput}
                  onChange={(e) => setCtcInput(e.target.value)}
                  placeholder="e.g. 900000"
                  required
                />
              </div>
              {current && (
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1">Reason for revision</label>
                  <Textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Annual appraisal increment"
                    required
                  />
                </div>
              )}
              {error && <div className="text-xs text-destructive">{error}</div>}
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-lg shadow hover:opacity-90 disabled:opacity-50 transition-colors"
              >
                {submitting ? "Saving…" : current ? "Save Revision" : "Set CTC"}
              </button>
            </form>

            {current && (
              <div className="mt-6 pt-6 border-t border-border">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                  Current Breakup ({inr(current.ctcAnnual)})
                </div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
                  <span className="text-muted-foreground">Basic</span><span className="text-right">{inr(current.basicAnnual)}</span>
                  <span className="text-muted-foreground">HRA</span><span className="text-right">{inr(current.hraAnnual)}</span>
                  <span className="text-muted-foreground">Conveyance</span><span className="text-right">{inr(current.conveyanceAnnual)}</span>
                  <span className="text-muted-foreground">Medical</span><span className="text-right">{inr(current.medicalAnnual)}</span>
                  <span className="text-muted-foreground">Flexi</span><span className="text-right">{inr(current.flexiAnnual)}</span>
                  <span className="text-muted-foreground">Gross</span><span className="text-right font-medium">{inr(current.grossAnnual)}</span>
                  <span className="text-muted-foreground">PT</span><span className="text-right">{inr(current.ptAnnual)}</span>
                  <span className="text-muted-foreground">PF (Employee)</span><span className="text-right">{inr(current.pfEmployeeAnnual)}</span>
                  <span className="text-muted-foreground">PF (Employer)</span><span className="text-right">{inr(current.pfEmployerAnnual)}</span>
                  <span className="text-muted-foreground">Gratuity</span><span className="text-right">{inr(current.gratuityAnnual)}</span>
                  <span className="text-muted-foreground">ESI Applicable</span>
                  <span className="text-right">
                    <Badge variant="outline" className={current.esiApplicable ? "bg-green-50 dark:bg-green-950 text-green-700 dark:text-green-400 border-green-200 dark:border-green-900" : "bg-muted text-muted-foreground border-border"}>
                      {current.esiApplicable ? "Yes" : "No"}
                    </Badge>
                  </span>
                  <span className="text-muted-foreground">Net Annual</span><span className="text-right font-semibold">{inr(current.netAnnual)}</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="text-sm font-semibold text-foreground mb-4">Revision History</div>
            {loading && <div className="text-sm text-muted-foreground">Loading…</div>}
            {!loading && history.length === 0 && (
              <div className="text-sm text-muted-foreground">No salary structure set yet.</div>
            )}
            <div className="space-y-3">
              {history.map((row) => (
                <div key={row.id} className="border border-border rounded-lg p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-foreground">{inr(row.ctcAnnual)}</span>
                    <Badge variant="outline" className={row.effectiveTo ? "bg-muted text-muted-foreground border-border" : "bg-green-50 dark:bg-green-950 text-green-700 dark:text-green-400 border-green-200 dark:border-green-900"}>
                      {row.effectiveTo ? "Past" : "Current"}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {new Date(row.effectiveFrom).toLocaleDateString()}
                    {row.effectiveTo ? ` – ${new Date(row.effectiveTo).toLocaleDateString()}` : " – present"}
                  </div>
                  {row.revisionReason && (
                    <div className="text-xs text-muted-foreground mt-1 italic">"{row.revisionReason}"</div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}

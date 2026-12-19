import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { hrmsApi, SalaryStructure, HrmsEmployee } from "../../services/hrmsApi";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

interface ComponentRow {
  label: string;
  calcType: string;
  monthly: number;
  annual: number;
  emphasize?: boolean;
}

function componentRows(s: SalaryStructure): ComponentRow[] {
  const rows: ComponentRow[] = [
    { label: "Basic", calcType: "% of CTC", monthly: s.basicAnnual, annual: s.basicAnnual },
    { label: "HRA", calcType: "% of Basic", monthly: s.hraAnnual, annual: s.hraAnnual },
    { label: "Conveyance Allowance", calcType: "Fixed", monthly: s.conveyanceAnnual, annual: s.conveyanceAnnual },
    { label: "Medical Allowance", calcType: "Fixed", monthly: s.medicalAnnual, annual: s.medicalAnnual },
    { label: "Flexi / Special Allowance", calcType: "Balancing figure", monthly: s.flexiAnnual, annual: s.flexiAnnual },
  ];
  return rows.map((r) => ({ ...r, monthly: r.annual / 12 }));
}

function deductionRows(s: SalaryStructure): ComponentRow[] {
  const rows: ComponentRow[] = [
    { label: "Professional Tax", calcType: "Fixed", monthly: s.ptAnnual, annual: s.ptAnnual },
    { label: "Provident Fund (Employee)", calcType: "% of Basic", monthly: s.pfEmployeeAnnual, annual: s.pfEmployeeAnnual },
  ];
  if (s.esiApplicable) {
    rows.push({ label: "ESI (Employee)", calcType: "% of Gross", monthly: s.esiEmployeeAnnual, annual: s.esiEmployeeAnnual });
  }
  return rows.map((r) => ({ ...r, monthly: r.annual / 12 }));
}

function employerCostRows(s: SalaryStructure): ComponentRow[] {
  const rows: ComponentRow[] = [
    { label: "Provident Fund (Employer)", calcType: "% of Basic", monthly: s.pfEmployerAnnual, annual: s.pfEmployerAnnual },
    { label: "Gratuity", calcType: "% of Basic", monthly: s.gratuityAnnual, annual: s.gratuityAnnual },
  ];
  if (s.esiApplicable) {
    rows.push({ label: "ESI (Employer)", calcType: "% of Gross", monthly: s.esiEmployerAnnual, annual: s.esiEmployerAnnual });
  }
  return rows.map((r) => ({ ...r, monthly: r.annual / 12 }));
}

// HR/Admin-only screen: view an employee's salary structure history and
// revise their CTC. Server-side RBAC (requireRole(HR, ADMIN) on the POST)
// is the real enforcement. This page assumes an HR/Admin user got here.
export default function EmployeeSalaryDetail() {
  const { empNo } = useParams<{ empNo: string }>();
  const [employee, setEmployee] = useState<HrmsEmployee | null>(null);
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
      hrmsApi.getEmployee(empNo).then(setEmployee).catch(() => setEmployee(null));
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
      setError(e?.message ?? "We couldn't save salary structure just now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageContainer title="Salary Template">
      <div className="max-w-5xl space-y-6">
        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between mb-5">
              <div>
                <div className="text-label font-medium text-foreground">{employee?.name ?? empNo}</div>
                <div className="text-caption text-muted-foreground font-mono mt-0.5">{empNo}</div>
              </div>
              {employee?.employmentType && (
                <Badge variant="secondary">
                  {employee.employmentType.charAt(0) + employee.employmentType.slice(1).toLowerCase()}
                </Badge>
              )}
            </div>

            <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-4">
              <div>
                <Label className="text-label mb-1 block">Annual CTC *</Label>
                <Input
                  type="number"
                  min={1}
                  value={ctcInput}
                  onChange={(e) => setCtcInput(e.target.value)}
                  placeholder="e.g. 900000"
                  className="w-48"
                  required
                />
              </div>
              <div>
                <Label className="text-label mb-1 block">Effective Date</Label>
                <div className="h-9 flex items-center px-3 text-caption text-muted-foreground border border-border rounded-field bg-muted w-40">
                  {current ? new Date(current.effectiveFrom).toLocaleDateString("en-GB") : "Upon saving"}
                </div>
              </div>
              {current && (
                <div className="flex-1 min-w-[220px]">
                  <Label className="text-label mb-1 block">Reason for revision *</Label>
                  <Textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Annual appraisal increment"
                    className="h-9 min-h-9"
                    required
                  />
                </div>
              )}
              <Button write type="submit" disabled={submitting} className="shrink-0">
                {submitting ? "Saving..." : current ? "Revise" : "Set CTC"}
              </Button>
            </form>
            {error && <div className="text-caption text-crit mt-3">{error}</div>}

            {current && (
              <div className="flex items-center gap-2 mt-5 pt-5 border-t border-border">
                <span className="text-caption text-muted-foreground mr-1">Statutory components:</span>
                <Badge variant="success">Provident Fund</Badge>
                <Badge variant="success">Professional Tax</Badge>
                <Badge variant={current.esiApplicable ? "success" : "secondary"}>
                  ESI {current.esiApplicable ? "(applicable)" : "(not applicable)"}
                </Badge>
              </div>
            )}
          </CardContent>
        </Card>

        {current && (
          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="text-overline text-muted-foreground mb-4">Salary Components</div>
              <div className="overflow-x-auto min-w-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Component</TableHead>
                      <TableHead>Calculation Type</TableHead>
                      <TableHead className="text-right">Monthly Amount</TableHead>
                      <TableHead className="text-right">Annual Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {componentRows(current).map((row) => (
                      <TableRow key={row.label}>
                        <TableCell className="text-foreground">{row.label}</TableCell>
                        <TableCell className="text-muted-foreground">{row.calcType}</TableCell>
                        <TableCell className="text-right text-muted-foreground">{inr(row.monthly)}</TableCell>
                        <TableCell className="text-right text-muted-foreground">{inr(row.annual)}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-primary/5">
                      <TableCell className="font-medium text-foreground" colSpan={2}>Gross Salary</TableCell>
                      <TableCell className="text-right font-medium text-foreground">{inr(current.grossAnnual / 12)}</TableCell>
                      <TableCell className="text-right font-medium text-foreground">{inr(current.grossAnnual)}</TableCell>
                    </TableRow>
                    {deductionRows(current).map((row) => (
                      <TableRow key={row.label}>
                        <TableCell className="text-foreground">{row.label}</TableCell>
                        <TableCell className="text-muted-foreground">{row.calcType}</TableCell>
                        <TableCell className="text-right text-muted-foreground">-{inr(row.monthly)}</TableCell>
                        <TableCell className="text-right text-muted-foreground">-{inr(row.annual)}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-primary/10">
                      <TableCell className="font-bold text-foreground" colSpan={2}>Net Salary</TableCell>
                      <TableCell className="text-right font-bold text-foreground">{inr(current.netAnnual / 12)}</TableCell>
                      <TableCell className="text-right font-bold text-foreground">{inr(current.netAnnual)}</TableCell>
                    </TableRow>
                    {employerCostRows(current).map((row) => (
                      <TableRow key={row.label} className="opacity-70">
                        <TableCell className="text-foreground">{row.label} <span className="text-caption text-muted-foreground">(employer cost)</span></TableCell>
                        <TableCell className="text-muted-foreground">{row.calcType}</TableCell>
                        <TableCell className="text-right text-muted-foreground">{inr(row.monthly)}</TableCell>
                        <TableCell className="text-right text-muted-foreground">{inr(row.annual)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        )}

        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="text-label font-medium text-foreground mb-4">Revision History</div>
            {loading && <div className="text-body text-muted-foreground">Loading...</div>}
            {!loading && history.length === 0 && (
              <div className="text-body text-muted-foreground">No salary structure set yet.</div>
            )}
            <div className="space-y-3">
              {history.map((row) => (
                <div key={row.id} className="border border-border rounded-card p-3 text-caption">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-foreground">{inr(row.ctcAnnual)}</span>
                    <Badge variant={row.effectiveTo ? "secondary" : "success"}>
                      {row.effectiveTo ? "Past" : "Current"}
                    </Badge>
                  </div>
                  <div className="text-caption text-muted-foreground mt-1">
                    {new Date(row.effectiveFrom).toLocaleDateString("en-GB")}
                    {row.effectiveTo ? ` - ${new Date(row.effectiveTo).toLocaleDateString("en-GB")}` : " - present"}
                  </div>
                  {row.revisionReason && (
                    <div className="text-caption text-muted-foreground mt-1 italic">"{row.revisionReason}"</div>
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

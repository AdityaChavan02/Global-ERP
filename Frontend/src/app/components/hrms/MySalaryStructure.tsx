import { useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { hrmsApi, SalaryStructure } from "../../services/hrmsApi";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

function getMyEmpno(): string | null {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    return JSON.parse(raw)?.employee_id ?? null;
  } catch {
    return null;
  }
}

// HRMS spec 6.2: read-only rendering of the employee's own current salary
// structure. No edit capability whatsoever on the employee side — only
// HR/Admin can create a revision (see EmployeeSalaryDetail.tsx).
export default function MySalaryStructure() {
  const [structure, setStructure] = useState<SalaryStructure | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const empno = getMyEmpno();

  useEffect(() => {
    if (!empno) {
      setError("No employee record is linked to this account.");
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const res = await hrmsApi.getSalaryStructure(empno);
        setStructure(res.data as SalaryStructure);
      } catch (e: any) {
        setError(e?.message ?? "No salary structure found yet — check with HR.");
      } finally {
        setLoading(false);
      }
    })();
  }, [empno]);

  return (
    <PageContainer title="My Salary Structure">
      <Card className="border-border max-w-2xl">
        <CardContent className="pt-6">
          {loading && <div className="text-sm text-muted-foreground py-8 text-center">Loading…</div>}
          {!loading && error && (
            <div className="text-sm text-muted-foreground py-8 text-center">{error}</div>
          )}
          {!loading && structure && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-muted-foreground uppercase tracking-wide font-medium">Annual CTC</div>
                  <div className="text-2xl font-semibold text-foreground">{inr(structure.ctcAnnual)}</div>
                </div>
                <Badge variant="outline" className="text-muted-foreground">
                  Effective {new Date(structure.effectiveFrom).toLocaleDateString()}
                </Badge>
              </div>

              <div>
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Annual Breakup</div>
                <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
                  <Row label="Basic" value={structure.basicAnnual} />
                  <Row label="HRA" value={structure.hraAnnual} />
                  <Row label="Conveyance Allowance" value={structure.conveyanceAnnual} />
                  <Row label="Medical Allowance" value={structure.medicalAnnual} />
                  <Row label="Flexi / Special Allowance" value={structure.flexiAnnual} />
                  <Row label="Gross Salary" value={structure.grossAnnual} strong />
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Deductions &amp; Contributions</div>
                <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
                  <Row label="Professional Tax" value={structure.ptAnnual} />
                  <Row label="Employee PF" value={structure.pfEmployeeAnnual} />
                  <Row label="Employer PF" value={structure.pfEmployerAnnual} />
                  <Row label="Gratuity" value={structure.gratuityAnnual} />
                  {structure.esiApplicable && (
                    <>
                      <Row label="Employee ESI" value={structure.esiEmployeeAnnual} />
                      <Row label="Employer ESI" value={structure.esiEmployerAnnual} />
                    </>
                  )}
                  <Row label="Net Annual (take-home basis)" value={structure.netAnnual} strong />
                </div>
              </div>

              <p className="text-xs text-muted-foreground pt-2 border-t border-border">
                This figure excludes TDS, which varies by declared investments and is shown on your payslip.
                For questions about your structure, contact HR.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}

function Row({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <>
      <div className={strong ? "font-semibold text-foreground" : "text-muted-foreground"}>{label}</div>
      <div className={`text-right ${strong ? "font-semibold text-foreground" : "text-foreground"}`}>{inr(value)}</div>
    </>
  );
}

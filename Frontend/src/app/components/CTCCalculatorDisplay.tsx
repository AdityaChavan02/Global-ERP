import { CTCBreakdown } from "../utils/ctcCalculator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

interface CTCCalculatorDisplayProps {
  breakdown: CTCBreakdown;
  ctcAmount: number;
}

export default function CTCCalculatorDisplay({ breakdown, ctcAmount }: CTCCalculatorDisplayProps) {
  const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

  return (
    <div className="bg-card rounded-card border border-border p-6 space-y-6">
      {/* CTC Input Summary */}
      <div className="bg-gradient-to-r from-primary to-brand-2 rounded-card p-6 text-primary-foreground">
        <div className="grid grid-cols-1 @lg:grid-cols-3 gap-6">
          <div>
            <p className="text-caption opacity-80 mb-1">Total CTC (Annual)</p>
            <p className="text-metric font-semibold">₹ {fmt(ctcAmount)}</p>
          </div>
          <div>
            <p className="text-caption opacity-80 mb-1">Gross Salary (Annual)</p>
            <p className="text-metric font-semibold">₹ {fmt(breakdown.grossSalary)}</p>
          </div>
          <div>
            <p className="text-caption opacity-80 mb-1">Net Take-Home (Annual)</p>
            <p className="text-metric font-semibold">₹ {fmt(breakdown.netSalary)}</p>
          </div>
        </div>
      </div>

      {/* Employee Side Breakdown */}
      <div className="space-y-4">
        <h3 className="text-section text-primary border-b-2 border-primary pb-2">Employee Side Breakdown</h3>

        {/* Earnings */}
        <div className="bg-muted rounded-card overflow-hidden">
          <Table className="text-caption">
            <TableHeader>
              <TableRow className="bg-primary/10">
                <TableHead className="text-overline text-foreground">Components</TableHead>
                <TableHead className="text-overline text-foreground text-right">Annual</TableHead>
                <TableHead className="text-overline text-foreground text-right">Monthly</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[
                { label: "BASIC + DA", annual: breakdown.basicPlusDa, monthly: breakdown.monthlyBreakdown.basicPlusDa },
                { label: "HRA (50% of BASIC + DA)", annual: breakdown.hra, monthly: breakdown.monthlyBreakdown.hra },
                { label: "Conveyance Allowance", annual: breakdown.conveyanceAllowance, monthly: breakdown.monthlyBreakdown.conveyanceAllowance },
                { label: "Medical Allowance", annual: breakdown.medicalAllowance, monthly: breakdown.monthlyBreakdown.medicalAllowance },
                { label: "Flexi Allowance", annual: breakdown.flexiAllowance, monthly: breakdown.monthlyBreakdown.flexiAllowance },
              ].map((row) => (
                <TableRow key={row.label}>
                  <TableCell className="text-foreground">{row.label}</TableCell>
                  <TableCell className="text-right text-foreground tabular">₹ {fmt(row.annual)}</TableCell>
                  <TableCell className="text-right text-foreground tabular">₹ {fmt(row.monthly)}</TableCell>
                </TableRow>
              ))}

              <TableRow className="bg-warn-soft font-semibold">
                <TableCell className="py-3 text-foreground">Gross Salary</TableCell>
                <TableCell className="py-3 text-right text-foreground tabular">₹ {fmt(breakdown.grossSalary)}</TableCell>
                <TableCell className="py-3 text-right text-foreground tabular">₹ {fmt(breakdown.monthlyBreakdown.grossSalary)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        {/* Deductions */}
        <div className="bg-muted rounded-card overflow-hidden">
          <Table className="text-caption">
            <TableHeader>
              <TableRow className="bg-crit-soft">
                <TableHead className="text-overline text-foreground">Deductions</TableHead>
                <TableHead className="text-overline text-foreground text-right">Annual</TableHead>
                <TableHead className="text-overline text-foreground text-right">Monthly</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[
                { label: "PT", annual: breakdown.pt, monthly: breakdown.monthlyBreakdown.pt },
                { label: "PF", annual: breakdown.pf, monthly: breakdown.monthlyBreakdown.pf },
                { label: "ESI Employee", annual: breakdown.esi, monthly: breakdown.monthlyBreakdown.esi },
                { label: "TDS", annual: breakdown.tds, monthly: breakdown.monthlyBreakdown.tds },
              ].map((row) => (
                <TableRow key={row.label}>
                  <TableCell className="text-foreground">{row.label}</TableCell>
                  <TableCell className="text-right text-foreground tabular">- ₹ {fmt(row.annual)}</TableCell>
                  <TableCell className="text-right text-foreground tabular">- ₹ {fmt(row.monthly)}</TableCell>
                </TableRow>
              ))}

              <TableRow className="bg-warn-soft font-semibold">
                <TableCell className="py-3 text-foreground">Net Salary (Take-Home)</TableCell>
                <TableCell className="py-3 text-right text-foreground tabular">₹ {fmt(breakdown.netSalary)}</TableCell>
                <TableCell className="py-3 text-right text-foreground tabular">₹ {fmt(breakdown.monthlyBreakdown.netSalary)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Employer Side Breakdown */}
      <div className="space-y-4">
        <h3 className="text-section text-primary border-b-2 border-primary pb-2">Employer Contributions & Benefits</h3>

        <div className="bg-muted rounded-card overflow-hidden">
          <Table className="text-caption">
            <TableHeader>
              <TableRow className="bg-good-soft">
                <TableHead className="text-overline text-foreground">Components</TableHead>
                <TableHead className="text-overline text-foreground text-right">Annual</TableHead>
                <TableHead className="text-overline text-foreground text-right">Monthly</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow className="font-semibold bg-primary/10">
                <TableCell colSpan={3} className="text-foreground">Employer Contributions</TableCell>
              </TableRow>

              {[
                { label: "PF", annual: breakdown.pfEmployer, monthly: breakdown.monthlyBreakdown.pfEmployer },
                { label: "ESI Employer", annual: breakdown.esiEmployer, monthly: breakdown.monthlyBreakdown.esiEmployer },
              ].map((row) => (
                <TableRow key={row.label}>
                  <TableCell className="text-foreground">{row.label}</TableCell>
                  <TableCell className="text-right text-foreground tabular">₹ {fmt(row.annual)}</TableCell>
                  <TableCell className="text-right text-foreground tabular">₹ {fmt(row.monthly)}</TableCell>
                </TableRow>
              ))}

              <TableRow className="bg-warn-soft font-semibold">
                <TableCell className="py-3 text-foreground">Total Employer Contribution</TableCell>
                <TableCell className="py-3 text-right text-foreground tabular">₹ {fmt(breakdown.totalEmployerContribution)}</TableCell>
                <TableCell className="py-3 text-right text-foreground tabular">₹ {fmt(breakdown.monthlyBreakdown.totalEmployerContribution)}</TableCell>
              </TableRow>

              <TableRow className="font-semibold bg-secondary/10">
                <TableCell colSpan={3} className="text-foreground">Statutory Benefits</TableCell>
              </TableRow>

              {[
                { label: "Gratuity (4.81%)", annual: breakdown.gratuity, monthly: breakdown.monthlyBreakdown.gratuity },
                { label: "Reimbursement", annual: breakdown.reimbursement, monthly: breakdown.monthlyBreakdown.reimbursement },
                { label: "Variable", annual: breakdown.variable, monthly: breakdown.monthlyBreakdown.variable },
              ].map((row) => (
                <TableRow key={row.label}>
                  <TableCell className="text-foreground">{row.label}</TableCell>
                  <TableCell className="text-right text-foreground tabular">₹ {fmt(row.annual)}</TableCell>
                  <TableCell className="text-right text-foreground tabular">₹ {fmt(row.monthly)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Final Summary */}
      <div className="bg-gradient-to-r from-good to-primary rounded-card p-6 text-primary-foreground">
        <div className="grid grid-cols-1 @lg:grid-cols-2 gap-6">
          <div>
            <p className="text-caption opacity-80 mb-2">Employee Cost (Gross Salary)</p>
            <p className="text-metric font-semibold mb-4">₹ {fmt(breakdown.grossSalary)}</p>
            <p className="text-caption opacity-70">What employee receives directly</p>
          </div>
          <div>
            <p className="text-caption opacity-80 mb-2">Total Company Cost (CTC)</p>
            <p className="text-metric font-semibold mb-4">₹ {fmt(breakdown.totalCTC)}</p>
            <p className="text-caption opacity-70">Total investment by company (Gross + Employer Contribution + Benefits)</p>
          </div>
        </div>
      </div>
    </div>
  );
}

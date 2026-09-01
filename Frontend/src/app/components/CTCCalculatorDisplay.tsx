import { CTCBreakdown } from "../utils/ctcCalculator";

interface CTCCalculatorDisplayProps {
  breakdown: CTCBreakdown;
  ctcAmount: number;
}

export default function CTCCalculatorDisplay({ breakdown, ctcAmount }: CTCCalculatorDisplayProps) {
  const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

  return (
    <div className="bg-card rounded-lg border border-border p-6 space-y-6">
      {/* CTC Input Summary */}
      <div className="bg-gradient-to-r from-primary to-brand-2 rounded-lg p-6 text-primary-foreground">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <p className="text-sm opacity-80 mb-1">Total CTC (Annual)</p>
            <p className="text-3xl font-bold">₹ {fmt(ctcAmount)}</p>
          </div>
          <div>
            <p className="text-sm opacity-80 mb-1">Gross Salary (Annual)</p>
            <p className="text-3xl font-bold">₹ {fmt(breakdown.grossSalary)}</p>
          </div>
          <div>
            <p className="text-sm opacity-80 mb-1">Net Take-Home (Annual)</p>
            <p className="text-3xl font-bold">₹ {fmt(breakdown.netSalary)}</p>
          </div>
        </div>
      </div>

      {/* Employee Side Breakdown */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-primary border-b-2 border-primary pb-2">Employee Side Breakdown</h3>

        {/* Earnings */}
        <div className="bg-muted rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <tbody className="divide-y">
              <tr className="bg-blue-100">
                <td className="px-4 py-2 font-semibold text-foreground">Components</td>
                <td className="px-4 py-2 font-semibold text-foreground text-right">Annual</td>
                <td className="px-4 py-2 font-semibold text-foreground text-right">Monthly</td>
              </tr>

              {[
                { label: "BASIC + DA", annual: breakdown.basicPlusDa, monthly: breakdown.monthlyBreakdown.basicPlusDa },
                { label: "HRA (50% of BASIC + DA)", annual: breakdown.hra, monthly: breakdown.monthlyBreakdown.hra },
                { label: "Conveyance Allowance", annual: breakdown.conveyanceAllowance, monthly: breakdown.monthlyBreakdown.conveyanceAllowance },
                { label: "Medical Allowance", annual: breakdown.medicalAllowance, monthly: breakdown.monthlyBreakdown.medicalAllowance },
                { label: "Flexi Allowance", annual: breakdown.flexiAllowance, monthly: breakdown.monthlyBreakdown.flexiAllowance },
              ].map((row) => (
                <tr key={row.label} className="hover:bg-muted">
                  <td className="px-4 py-2 text-foreground">{row.label}</td>
                  <td className="px-4 py-2 text-right text-foreground">₹ {fmt(row.annual)}</td>
                  <td className="px-4 py-2 text-right text-foreground">₹ {fmt(row.monthly)}</td>
                </tr>
              ))}

              <tr className="bg-yellow-100 font-semibold">
                <td className="px-4 py-3 text-foreground">Gross Salary</td>
                <td className="px-4 py-3 text-right text-foreground">₹ {fmt(breakdown.grossSalary)}</td>
                <td className="px-4 py-3 text-right text-foreground">₹ {fmt(breakdown.monthlyBreakdown.grossSalary)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Deductions */}
        <div className="bg-muted rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <tbody className="divide-y">
              <tr className="bg-red-100">
                <td className="px-4 py-2 font-semibold text-foreground">Deductions</td>
                <td className="px-4 py-2 font-semibold text-foreground text-right">Annual</td>
                <td className="px-4 py-2 font-semibold text-foreground text-right">Monthly</td>
              </tr>

              {[
                { label: "PT", annual: breakdown.pt, monthly: breakdown.monthlyBreakdown.pt },
                { label: "PF", annual: breakdown.pf, monthly: breakdown.monthlyBreakdown.pf },
                { label: "ESI Employee", annual: breakdown.esi, monthly: breakdown.monthlyBreakdown.esi },
                { label: "TDS", annual: breakdown.tds, monthly: breakdown.monthlyBreakdown.tds },
              ].map((row) => (
                <tr key={row.label} className="hover:bg-muted">
                  <td className="px-4 py-2 text-foreground">{row.label}</td>
                  <td className="px-4 py-2 text-right text-foreground">– ₹ {fmt(row.annual)}</td>
                  <td className="px-4 py-2 text-right text-foreground">– ₹ {fmt(row.monthly)}</td>
                </tr>
              ))}

              <tr className="bg-yellow-100 font-semibold">
                <td className="px-4 py-3 text-foreground">Net Salary (Take-Home)</td>
                <td className="px-4 py-3 text-right text-foreground">₹ {fmt(breakdown.netSalary)}</td>
                <td className="px-4 py-3 text-right text-foreground">₹ {fmt(breakdown.monthlyBreakdown.netSalary)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Employer Side Breakdown */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-primary border-b-2 border-primary pb-2">Employer Contributions & Benefits</h3>

        <div className="bg-muted rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <tbody className="divide-y">
              <tr className="bg-green-100">
                <td className="px-4 py-2 font-semibold text-foreground">Components</td>
                <td className="px-4 py-2 font-semibold text-foreground text-right">Annual</td>
                <td className="px-4 py-2 font-semibold text-foreground text-right">Monthly</td>
              </tr>

              <tr className="font-semibold bg-blue-50">
                <td colSpan={3} className="px-4 py-2 text-foreground">Employer Contributions</td>
              </tr>

              {[
                { label: "PF", annual: breakdown.pfEmployer, monthly: breakdown.monthlyBreakdown.pfEmployer },
                { label: "ESI Employer", annual: breakdown.esiEmployer, monthly: breakdown.monthlyBreakdown.esiEmployer },
              ].map((row) => (
                <tr key={row.label} className="hover:bg-muted">
                  <td className="px-4 py-2 text-foreground">{row.label}</td>
                  <td className="px-4 py-2 text-right text-foreground">₹ {fmt(row.annual)}</td>
                  <td className="px-4 py-2 text-right text-foreground">₹ {fmt(row.monthly)}</td>
                </tr>
              ))}

              <tr className="bg-yellow-100 font-semibold">
                <td className="px-4 py-3 text-foreground">Total Employer Contribution</td>
                <td className="px-4 py-3 text-right text-foreground">₹ {fmt(breakdown.totalEmployerContribution)}</td>
                <td className="px-4 py-3 text-right text-foreground">₹ {fmt(breakdown.monthlyBreakdown.totalEmployerContribution)}</td>
              </tr>

              <tr className="font-semibold bg-purple-50">
                <td colSpan={3} className="px-4 py-2 text-foreground">Statutory Benefits</td>
              </tr>

              {[
                { label: "Gratuity (4.81%)", annual: breakdown.gratuity, monthly: breakdown.monthlyBreakdown.gratuity },
                { label: "Reimbursement", annual: breakdown.reimbursement, monthly: breakdown.monthlyBreakdown.reimbursement },
                { label: "Variable", annual: breakdown.variable, monthly: breakdown.monthlyBreakdown.variable },
              ].map((row) => (
                <tr key={row.label} className="hover:bg-muted">
                  <td className="px-4 py-2 text-foreground">{row.label}</td>
                  <td className="px-4 py-2 text-right text-foreground">₹ {fmt(row.annual)}</td>
                  <td className="px-4 py-2 text-right text-foreground">₹ {fmt(row.monthly)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Final Summary */}
      <div className="bg-gradient-to-r from-green-500 to-blue-500 rounded-lg p-6 text-primary-foreground">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <p className="text-sm opacity-80 mb-2">Employee Cost (Gross Salary)</p>
            <p className="text-2xl font-bold mb-4">₹ {fmt(breakdown.grossSalary)}</p>
            <p className="text-xs opacity-70">What employee receives directly</p>
          </div>
          <div>
            <p className="text-sm opacity-80 mb-2">Total Company Cost (CTC)</p>
            <p className="text-2xl font-bold mb-4">₹ {fmt(breakdown.totalCTC)}</p>
            <p className="text-xs opacity-70">Total investment by company (Gross + Employer Contribution + Benefits)</p>
          </div>
        </div>
      </div>
    </div>
  );
}

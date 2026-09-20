import { OfferSalaryRow } from "../../utils/ctcCalculator";

const inr = (n: number) => Math.round(n).toLocaleString("en-IN");

/**
 * The offer-letter salary structure - earnings, gross, deductions, net
 * take-home and the employer-side cost. Shared by the HR "Send offer"
 * preview and the candidate-facing accept page so both show identical
 * numbers. Rows come from {@link buildOfferSalaryRows}.
 */
export default function OfferSalaryTable({ rows }: { rows: OfferSalaryRow[] }) {
  return (
    <div className="rounded-field border border-border overflow-hidden">
      <div className="px-3 py-2 bg-muted/60 text-overline text-muted-foreground">
        Salary structure - Annexure 1
      </div>
      <table className="w-full text-caption">
        <thead>
          <tr className="text-overline text-muted-foreground border-b border-border">
            <th className="text-left font-medium px-3 py-1.5">Component</th>
            <th className="text-right font-medium px-3 py-1.5">Annual (INR)</th>
            <th className="text-right font-medium px-3 py-1.5">Monthly (INR)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const strong = r.kind === "subtotal" || r.label === "Total cost to company";
            const sign = r.kind === "deduction" ? "- " : "";
            return (
              <tr
                key={r.label}
                className={`border-t border-border/60 ${
                  strong ? "font-medium text-foreground" : "text-muted-foreground"
                } ${r.kind === "deduction" ? "text-crit" : ""}`}
              >
                <td className="px-3 py-1.5">{r.label}</td>
                <td className="px-3 py-1.5 text-right tabular">{sign}{inr(r.annual)}</td>
                <td className="px-3 py-1.5 text-right tabular">{sign}{inr(r.monthly)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

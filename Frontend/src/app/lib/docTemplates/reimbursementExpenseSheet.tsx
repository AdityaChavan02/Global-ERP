import type { DocTemplateDefinition, SignatureInfo } from "./types";

export interface ReimbursementSheetData {
  employeeName: string;
  employeeEmpno: string;
  designation?: string | null;
  department?: string | null;
  billToLabel: string;
  projectLabel?: string | null;
  expenseCategory: "TRAVEL_CONVEYANCE" | "ACCOMMODATION_REFRESHMENT" | "OTHER";
  description: string;
  amount: number;
  createdAt: string;
  approverName: string;
  approverDesignation?: string | null;
  employeeSignedAt: string | null;
  approverSignedAt: string | null;
}

const cell: React.CSSProperties = { border: "1px solid #d6dae2", padding: "4mm", fontSize: "9pt" };
const headCell: React.CSSProperties = { ...cell, background: "#f2f4f8", fontWeight: 700, textAlign: "left" };
const fmtRupee = (n: number) => `Rs. ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB");

/** Not a component - a plain data-to-JSX helper, so this template module
 * stays a single non-component export (react-refresh/only-export-components
 * only tolerates a file exporting purely components). */
const expenseTableSection = (title: string, description: string | null, amount: number) => (
  <div style={{ marginBottom: "8mm" }}>
    <div style={{ fontWeight: 700, fontSize: "10pt", marginBottom: "2mm" }}>{title}</div>
    <table style={{ width: "100%", borderCollapse: "collapse" }}>
      <thead>
        <tr>
          <th style={headCell}>Description</th>
          <th style={{ ...headCell, textAlign: "right", width: "35mm" }}>Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style={cell}>{description ?? "-"}</td>
          <td style={{ ...cell, textAlign: "right" }}>{description ? fmtRupee(amount) : "-"}</td>
        </tr>
      </tbody>
      <tfoot>
        <tr>
          <td style={{ ...headCell, textAlign: "right" }}>Subtotal</td>
          <td style={{ ...headCell, textAlign: "right" }}>{fmtRupee(description ? amount : 0)}</td>
        </tr>
      </tfoot>
    </table>
  </div>
);

export const reimbursementExpenseSheetTemplate: DocTemplateDefinition<ReimbursementSheetData> = {
  id: "reimbursement-expense-sheet",
  title: "Monthly Expense Sheet",
  filename: (data) => `Expense-Sheet-${data.employeeEmpno}-${data.createdAt.slice(0, 10)}`,
  render: (data) => {
    const travelDescription = data.expenseCategory === "TRAVEL_CONVEYANCE" ? data.description : null;
    const accommodationDescription = data.expenseCategory === "ACCOMMODATION_REFRESHMENT" ? data.description : null;

    return (
      <div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "3mm 8mm", fontSize: "9.5pt", marginBottom: "8mm" }}>
          <div><strong>Employee:</strong> {data.employeeName} ({data.employeeEmpno})</div>
          <div><strong>Date:</strong> {fmtDate(data.createdAt)}</div>
          <div><strong>Designation:</strong> {data.designation ?? "-"}</div>
          <div><strong>Department:</strong> {data.department ?? "-"}</div>
          <div><strong>Bill To:</strong> {data.billToLabel}{data.projectLabel ? ` - ${data.projectLabel}` : ""}</div>
          <div><strong>Approved By:</strong> {data.approverName}{data.approverDesignation ? `, ${data.approverDesignation}` : ""}</div>
        </div>

        {expenseTableSection("Travel / Conveyance", travelDescription, data.amount)}
        {expenseTableSection("Accommodation / Refreshment", accommodationDescription, data.amount)}

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "4mm" }}>
          <table style={{ borderCollapse: "collapse" }}>
            <tbody>
              <tr>
                <td style={{ ...headCell, textAlign: "right" }}>Grand Total</td>
                <td style={{ ...headCell, textAlign: "right", width: "35mm" }}>{fmtRupee(data.amount)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    );
  },
  signatures: (data): SignatureInfo[] => [
    { label: `Employee - ${data.employeeName}`, signedName: data.employeeSignedAt ? data.employeeName : null, signedAt: data.employeeSignedAt },
    { label: `Approved By - ${data.approverName}`, signedName: data.approverSignedAt ? data.approverName : null, signedAt: data.approverSignedAt },
  ],
};

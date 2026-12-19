import { API_BASE, refreshOnce } from "../services/apiClient";

/** Asks the server to draw the payslip (the same design that is emailed) and returns it as a PDF file. */
export async function fetchPayslipPdf(payslip: Record<string, unknown>, fileName: string): Promise<File> {
  const send = () =>
    fetch(`${API_BASE}/payslips/render-pdf`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(payslip),
    });
  let res = await send();
  if (res.status === 401 && (await refreshOnce())) res = await send();
  if (!res.ok) throw new Error("We couldn't draw the payslip PDF. Please try again just now. Please try again.");
  const blob = await res.blob();
  return new File([blob], fileName, { type: "application/pdf" });
}

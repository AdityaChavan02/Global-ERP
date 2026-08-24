/* src/app/services/payslipApi.ts */
import { request, ApiResponse } from "./apiClient";

export interface Payslip {
  id: string;
  empNo: string;
  employeeName: string;
  designation: string | null;
  department: string | null;
  payMonth: number;
  payYear: number;
  totalDays: number;
  lopDays: number;
  paidDays: number;
  annualCtc: number;
  basicSalary: number;
  hra: number;
  conveyance: number;
  medicalAllowance: number;
  flexiAllowance: number;
  grossEarnings: number;
  epf: number;
  pt: number;
  esi: number;
  tds: number;
  totalDeductions: number;
  employerEpf: number;
  employerEsi: number;
  netPayable: number;
  generatedAt: string;
}

export const payslipApi = {
  generate: (data: Omit<Payslip, "id" | "generatedAt">) =>
    request<ApiResponse<Payslip>>(`/payslips/generate`, { method: "POST", body: JSON.stringify(data) }),

  listMine: (empNo: string) => request<ApiResponse<Payslip[]>>(`/payslips/${encodeURIComponent(empNo)}`),
};

import { request } from "./apiClient";

export interface TravelClaimRecord {
  id: string;
  employeeCode: string;
  employeeName: string;
  projectCode: string;
  projectName: string;
  department: string;
  expenseDate: string;
  expenseType: string;
  fromLocation: string;
  toLocation: string;
  purpose: string;
  expenseAmount: number;
  clientBillable: "Yes" | "No";
  status?: "Approved" | "Pending" | "Policy Flag";
  addedByRole?: string;
}

export interface MasterEmployee {
  employeeCode: string;
  employeeName: string;
  department: string;
  designation: string;
  email?: string;
}

export async function getTravelClaims(): Promise<{ success: boolean; claims: TravelClaimRecord[] }> {
  return request<{ success: boolean; claims: TravelClaimRecord[] }>("/finance/travel-claims");
}

export async function createTravelClaim(
  data: Omit<TravelClaimRecord, "id">
): Promise<{ success: boolean; claim: TravelClaimRecord }> {
  return request<{ success: boolean; claim: TravelClaimRecord }>("/finance/travel-claims", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function deleteTravelClaim(id: string): Promise<{ success: boolean; message: string }> {
  return request<{ success: boolean; message: string }>(`/finance/travel-claims/${id}`, {
    method: "DELETE",
  });
}

export async function getMasterEmployees(): Promise<{ success: boolean; employees: MasterEmployee[] }> {
  return request<{ success: boolean; employees: MasterEmployee[] }>("/finance/master-employees");
}

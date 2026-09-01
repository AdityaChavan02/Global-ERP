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

export interface PmgBillingCollectionMonth {
  id: string;
  entryId: string;
  metric: string;
  month: string;
  amount: number;
  isActual: boolean;
}

export interface PmgBillingCollectionEntry {
  id: string;
  srNo: number;
  projectId?: string;
  projectName: string;
  location?: string;
  portfolio: string;
  openingOrder: number;
  currentOpenOrder: number;
  balanceAsOf?: string;
  status: string;
  months: PmgBillingCollectionMonth[];
}

export async function getBillingCollections(): Promise<{ success: boolean; data: PmgBillingCollectionEntry[] }> {
  return request<{ success: boolean; data: PmgBillingCollectionEntry[] }>("/pmg/billing-collection");
}

export async function updateBillingCollectionEntry(
  id: string,
  data: Partial<PmgBillingCollectionEntry>
): Promise<{ success: boolean; data: PmgBillingCollectionEntry }> {
  return request<{ success: boolean; data: PmgBillingCollectionEntry }>(`/pmg/billing-collection/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function upsertBillingCollectionMonth(
  id: string,
  data: { metric: string; month: string; amount: number; isActual: boolean }
): Promise<{ success: boolean; data: PmgBillingCollectionMonth }> {
  return request<{ success: boolean; data: PmgBillingCollectionMonth }>(`/pmg/billing-collection/${id}/months`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export interface PmgProjectAccess {
  id: string;
  projectId: string;
  employeeId: string;
  visibilityLevel: string;
  canEdit: boolean;
  isActive: boolean;
  grantedBy: string;
}

export async function getPmgProjectAccessRules(): Promise<{ success: boolean; access: PmgProjectAccess[] }> {
  return request<{ success: boolean; access: PmgProjectAccess[] }>("/pmg/access");
}

export async function grantPmgProjectAccess(
  data: { projectId: string; employeeId: string; visibilityLevel: string; canEdit: boolean }
): Promise<{ success: boolean; access: PmgProjectAccess }> {
  return request<{ success: boolean; access: PmgProjectAccess }>("/pmg/access", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function togglePmgProjectAccess(
  id: string,
  isActive: boolean
): Promise<{ success: boolean; access: PmgProjectAccess }> {
  return request<{ success: boolean; access: PmgProjectAccess }>(`/pmg/access/${id}/toggle`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

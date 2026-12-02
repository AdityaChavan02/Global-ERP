import { request } from "../../../services/apiClient";

export interface Category { key: string; label: string; fields: string[] }
export interface Meta { categories: Category[]; departments: string[]; me: { manage: boolean; senior: boolean; head: boolean; department: string | null } }
export interface Asset {
  id: string; code: string; barcode: string | null; name: string; category: string; department: string | null; assignedTo: string | null; assignedName?: string | null;
  status: "HEALTHY" | "NOT_HEALTHY" | "MAINTENANCE_REQUIRED"; purchaseDate: string | null; issueDate: string | null; returnDate: string | null; details: Record<string, string>;
  sourceType: string; vendorName: string | null; vendorContact: string | null; orderRef: string | null; purchaseCost: number | null; warrantyUntil: string | null;
  serviceContact: string | null; servicePhone: string | null; maintenanceDays: number | null; lastMaintenanceOn: string | null; nextMaintenanceOn: string | null;
  maintenanceCost: number | null; lifeYears: number | null; replacementCost: number | null;
}
export interface AssetEvent { id: string; type: string; doneOn: string | null; cost: number | null; performedBy: string | null; fromName: string | null; toName: string | null; byName: string | null; note: string | null; createdAt: string }
export interface CostLine { assetId: string; code: string; name: string; department: string | null; kind: "MAINTENANCE" | "REPLACEMENT"; dueOn: string; cost: number; overdue: boolean; basis: string; decision: string | null }
export interface Consumable { id: string; name: string; unit: string; department: string | null; reorderLevel: number; stock: number; supplier: string | null; unitCost: number | null; usedPerMonth: number; daysLeft: number | null; low: boolean; recent: { id: string; type: string; quantity: number; stockAfter: number; note: string | null; createdAt: string }[] }

const post = <T,>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) });
type R<T> = { success: boolean; data: T };
const item = (id: string) => `/asset-register/items/${encodeURIComponent(id)}`;

export const assetsApi = {
  meta: () => request<Meta>("/asset-register/meta"),
  list: () => request<R<Asset[]>>("/asset-register/items"),
  mine: () => request<R<Asset[]>>("/asset-register/mine"),
  one: (id: string) => request<R<Asset & { events: AssetEvent[] }>>(item(id)),
  label: (id: string) => request<{ code: string; name: string; qr: string }>(`${item(id)}/label`),
  create: (body: object) => post<R<Asset>>("/asset-register/items", body),
  update: (id: string, body: object) => request<R<Asset>>(item(id), { method: "PATCH", body: JSON.stringify(body) }),
  remove: (id: string) => request(item(id), { method: "DELETE" }),
  assign: (id: string, body: { employeeId: string; date: string; note?: string }) => post(`${item(id)}/assign`, body),
  status: (id: string, body: { status: string; note?: string }) => post(`${item(id)}/status`, body),
  maintenance: (id: string, body: object) => post(`${item(id)}/maintenance`, body),
  costs: (months: number) => request<{ total: number; spentLastYear: number; data: CostLine[] }>(`/asset-register/costs?months=${months}`),
  costDecision: (id: string, body: object) => post(`${item(id)}/cost-decision`, body),
  consumables: () => request<R<Consumable[]>>("/asset-register/consumables"),
  addConsumable: (body: object) => post("/asset-register/consumables", body),
  removeConsumable: (id: string) => request(`/asset-register/consumables/${id}`, { method: "DELETE" }),
  move: (id: string, body: object) => post(`/asset-register/consumables/${id}/move`, body),
};

export const STATUS_LABEL: Record<string, string> = { HEALTHY: "Healthy", NOT_HEALTHY: "Not healthy", MAINTENANCE_REQUIRED: "Requires maintenance" };
export const STATUS_VARIANT: Record<string, "success" | "critical" | "warning"> = { HEALTHY: "success", NOT_HEALTHY: "critical", MAINTENANCE_REQUIRED: "warning" };
export const day = (d?: string | null) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");
export const rupees = (n?: number | null) => (n == null ? "—" : `₹${Math.round(n).toLocaleString("en-IN")}`);
export const todayKey = () => new Date().toLocaleDateString("en-CA");
export const isDue = (a: Asset) => !!a.nextMaintenanceOn && a.nextMaintenanceOn <= new Date(Date.now() + 7 * 86_400_000).toLocaleDateString("en-CA");

import { formatDisplayDate } from "../../../utils/dateFormat";
import { request, refreshOnce, API_BASE } from "../../../services/apiClient";
import { prepareInvoiceImage } from "../../../utils/invoiceImage";
import { readInBrowser } from "../../../utils/browserOcr";

export interface Category { key: string; label: string; fields: string[] }
export interface Meta { categories: Category[]; departments: string[]; me: { manage: boolean; senior: boolean; head: boolean; department: string | null } }
export interface Asset {
  id: string; code: string; barcode: string | null; name: string; category: string; department: string | null; assignedTo: string | null; assignedName?: string | null;
  inchargeEmpno?: string | null;
  status: "HEALTHY" | "NOT_HEALTHY" | "MAINTENANCE_REQUIRED" | "UNDER_MAINTENANCE"; purchaseDate: string | null; issueDate: string | null; returnDate: string | null; details: Record<string, string>;
  sourceType: string; vendorName: string | null; vendorContact: string | null; orderRef: string | null; purchaseCost: number | null; warrantyUntil: string | null;
  serviceContact: string | null; servicePhone: string | null; maintenanceDays: number | null; lastMaintenanceOn: string | null; nextMaintenanceOn: string | null;
  maintenanceCost: number | null; lifeYears: number | null; replacementCost: number | null;
  parentId: string | null; placement: "IN_USE" | "IN_STORE" | "IN_REPAIR" | "SCRAPPED"; criticality: "A" | "B" | "C" | null;
  spareOnHand: boolean | null; leadTimeDays: number | null; standby: string | null;
  parts?: { id: string; name: string; code: string; status: string }[];
}
export interface ReadInvoice { name: string | null; category: string | null; vendorName: string | null; vendorGstin: string | null; invoiceNumber: string | null; purchaseDate: string | null; purchaseCost: number | null; serial: string | null; warrantyUntil: string | null; readWith: "pdf-text" | "ocr" | "none"; warnings: string[]; readId: string | null }
export interface Part { id: string; parentId: string | null; code: string; name: string; category: string; status: Asset["status"]; criticality: string | null; warrantyUntil: string | null; serial: string | null; purchaseCost: number | null; gaps: string[] }
export interface Breakdown { id: string; assetId: string; assetName: string; stoppedAt: string; restoredAt: string | null; problem: string; cause: string | null; action: string | null; stoppedWork: boolean; cost: number | null; performedBy: string | null; reportedByName: string | null }
export interface AssetFile { id: string; assetId: string; assetName: string; kind: string; filename: string; amount: number | null; docDate: string | null; note: string | null; createdAt: string }
export interface Machine {
  parent: { id: string; name: string; code: string } | null;
  may: { work: boolean; money: boolean };
  parts: Part[]; breakdowns: Breakdown[]; downtime: { count: number; hours: number; daysBetween: number | null }; gaps: string[];
  spares: { id: string; code: string; name: string }[]; files: AssetFile[];
  used: { id: string; name: string; unit: string; quantity: number; on: string; value: number | null }[];
  history: HistoryLine[]; partStats: PartStat[]; retired: Retired[]; monthly: { month: string; cost: number }[] | null;
  money: { price: number | null; partsInside: number; spent: number; thisYear: number; lastYear: number; next12: number; coming: CostLine[]; invoiced: number; replacement: number | null; replaceWorthALook: boolean } | null;
}
export interface HistoryLine { id: string; type: string; assetId: string; assetName: string; doneOn: string | null; cost: number | null; performedBy: string | null; note: string | null; byName: string | null; createdAt: string }
export interface PartStat { id: string; vendorName: string | null; purchaseDate: string | null; fittedOn: string | null; serial: string | null; stops: number; hoursDown: number; spent: number | null; invoices: number; lastWork: string | null }
export interface Retired { id: string; code: string; name: string; vendorName: string | null; purchaseDate: string | null; purchaseCost: number | null; placement: Asset["placement"]; removedOn: string | null; why: string | null; invoices: number }
export interface MasterRow {
  id: string; code: string; name: string; category: string; department: string | null; parentId: string | null; placement: Asset["placement"]; criticality: string | null; status: Asset["status"];
  assignedTo: string | null; assignedName: string | null; incharge: { empno: string; name: string; explicit: boolean } | null; downSince: string | null; downWhat: string | null;
  lastMaintenanceOn: string | null; nextMaintenanceOn: string | null; warrantyUntil: string | null; purchaseDate: string | null; vendorName: string | null; parts: number;
  purchaseCost: number | null; spent: number | null; spentYear: number | null;
}
export interface Emergency { spares: { id: string; code: string; name: string }[]; contact: string | null; vendor: string | null; warrantyUntil: string | null; standby: string | null; leadTimeDays: number | null }
export interface LoosePart { id: string; code: string; name: string; department: string | null; placement: Asset["placement"] }
type Brief = { id: string; code: string; name: string; department: string | null; criticality: string | null; inside: string | null };
export interface Attention {
  down: (Brief & { problem: string; since: string; stoppedWork: boolean })[];
  unready: (Brief & { gaps: string[] })[];
  overdue: (Brief & { dueOn: string })[];
  warranty: (Brief & { until: string })[];
  replace: (Brief & { spent: number; replacement: number })[];
  low: { id: string; name: string; stock: number; unit: string }[];
  months: { month: string; maintenance: number; replacement: number }[] | null;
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
  machine: (id: string) => request<Machine>(`${item(id)}/machine`),
  looseParts: () => request<R<LoosePart[]>>("/asset-register/loose-parts"),
  parts: (id: string, body: object) => post<{ partId: string | null }>(`${item(id)}/parts`, body),
  placement: (id: string, placement: Asset["placement"]) => post(`${item(id)}/placement`, { placement }),
  breakdown: (id: string, body: object) => post<{ emergency: Emergency }>(`${item(id)}/breakdowns`, body),
  closeBreakdown: (id: string, body: object) => post(`/asset-register/breakdowns/${id}/close`, body),
  master: () => request<{ data: MasterRow[]; money: boolean }>("/asset-register/master"),
  log: (id: string, body: object) => post(`${item(id)}/log`, body),
  attention: () => request<Attention>("/asset-register/attention"),
  /** Reads an invoice and proposes the details. Nothing is saved. */
  readInvoice: async (file: File) => {
    // The picture is cleaned and read in the browser as well; the server reads it too and keeps whichever reading passes its checks.
    const clean = await prepareInvoiceImage(file);
    const browserText = await readInBrowser(clean);
    const send = () => { const form = new FormData(); form.append("browserText", browserText); form.append("file", clean); return fetch(`${API_BASE}/asset-register/read-invoice`, { method: "POST", body: form, credentials: "same-origin" }); };
    let res = await send();
    if (res.status === 401 && (await refreshOnce())) res = await send();
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.message || e.error || "We couldn't read the invoice just now. Please try again."); }
    return (await res.json()).data as ReadInvoice;
  },
  /** Tells the reader what the person finally saved, so every correction becomes a labelled example. */
  confirmRead: (readId: string | null, final: Record<string, unknown>) => (readId ? post(`/asset-register/reads/${readId}/confirm`, { final }).catch(() => undefined) : Promise.resolve()),
  removeFile: (id: string) => request(`/asset-register/files/${id}`, { method: "DELETE" }),
  upload: async (id: string, file: File, fields: Record<string, string>) => {
    const send = () => {
      const form = new FormData();
      for (const [k, v] of Object.entries(fields)) form.append(k, v);
      form.append("file", file);
      return fetch(`${API_BASE}${item(id)}/files`, { method: "POST", body: form, credentials: "same-origin" });
    };
    let res = await send();
    if (res.status === 401 && (await refreshOnce())) res = await send();
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.message || e.error || "We couldn't save the file just now. Please try again."); }
  },
  /** The window is opened first, so the browser does not treat it as a pop-up. */
  openFile: async (id: string) => {
    const tab = window.open("", "_blank");
    const get = () => fetch(`${API_BASE}/asset-register/files/${id}`, { credentials: "same-origin" });
    let res = await get();
    if (res.status === 401 && (await refreshOnce())) res = await get();
    if (!res.ok || !tab) { tab?.close(); throw new Error(tab ? "We couldn't open the file just now. Please try again." : "Allow pop-ups to open the file."); }
    tab.location.href = URL.createObjectURL(await res.blob());
  },
};

export const CRITICALITY: Record<string, { label: string; variant: "critical" | "warning" | "secondary" }> = {
  A: { label: "A · work stops", variant: "critical" }, B: { label: "B · work slows", variant: "warning" }, C: { label: "C · can wait", variant: "secondary" },
};
export const PLACEMENT: Record<string, string> = { IN_USE: "In use", IN_STORE: "In store", IN_REPAIR: "Out for repair", SCRAPPED: "Scrapped" };

export const STATUS_LABEL: Record<string, string> = { HEALTHY: "Healthy", NOT_HEALTHY: "Not healthy", MAINTENANCE_REQUIRED: "Needs maintenance", UNDER_MAINTENANCE: "Under maintenance" };
export const STATUS_VARIANT: Record<string, "success" | "critical" | "warning"> = { HEALTHY: "success", NOT_HEALTHY: "critical", MAINTENANCE_REQUIRED: "warning", UNDER_MAINTENANCE: "warning" };
export const day = (d?: string | null) => formatDisplayDate(d) || "—";
export const rupees = (n?: number | null) => (n == null ? "—" : `₹${Math.round(n).toLocaleString("en-IN")}`);
export const todayKey = () => new Date().toLocaleDateString("en-CA");
export const isDue = (a: Asset) => !!a.nextMaintenanceOn && a.nextMaintenanceOn <= new Date(Date.now() + 7 * 86_400_000).toLocaleDateString("en-CA");

/** "3 d 4 h", "5 h 10 m": how long something has been stopped, counted from when it stopped. */
export const downFor = (since: string | null, now = Date.now()) => {
  if (!since) return "";
  const mins = Math.max(0, Math.round((now - Date.parse(since)) / 60_000));
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  return d ? `${d} d ${h} h` : h ? `${h} h ${m} m` : `${m} m`;
};

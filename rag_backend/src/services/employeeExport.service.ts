import { companyName } from "../config/companyName";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage } from "pdf-lib";
import prisma from "../prisma/client";
import { maskAadhaar, maskPan } from "../utils/piiMask";
import { listMembers } from "./medicalFamily.service";
import { readFromStorage } from "../config/supabase-storage";

// Pay figures are left out on purpose: this export is for people records, and salary stays with Salary & Payroll.
const SKIP = new Set(["photoDataUrl", "ctcPA", "ctcBreakdown", "hourlyRate", "documents", "overtimeEligible", "overtimeThresholdHours", "organizationId", "deletedAt", "deletedBy", "rejectedBy", "approvedBy", "candidateId", "contractorId"]);
const words = (k: string) => k.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
const dmy = (v: Date | string | null) => { if (!v) return ""; const d = typeof v === "string" ? new Date(v) : v; return isNaN(+d) ? String(v) : d.toISOString().slice(0, 10).split("-").reverse().join("/"); };
/** One cell of text from any stored value: dates as dd/mm/yyyy, lists and objects as "key: value" lines. */
function cell(k: string, v: unknown): string {
  if (v == null || v === "") return "";
  if (k === "aadhaar") return maskAadhaar(String(v)) ?? "";
  if (k === "panNo") return maskPan(String(v)) ?? "";
  if (k === "bankAccountNumber") return "XXXXXX" + String(v).slice(-4);
  if (v instanceof Date) return dmy(v);
  if (Array.isArray(v)) return v.map((x) => cell(k, x)).filter(Boolean).join(v.some((x) => typeof x === "object") ? "\n" : ", ");
  if (typeof v === "object") return Object.entries(v as object).filter(([a, b]) => a !== "id" && b != null && String(b).trim() !== "").map(([a, b]) => `${words(a)}: ${b}`).join(", ");
  return String(v);
}
async function people(includeExited: boolean) {
  const rows = await prisma.employee.findMany({ where: includeExited ? {} : { status: { not: "EXITED" as any } }, orderBy: { EMPNO: "asc" } });
  return rows as Record<string, any>[];
}
const fields = (e: Record<string, any>) => Object.keys(e).filter((k) => !SKIP.has(k) && typeof e[k] !== "function" && !["manager", "directReports", "contractor", "organization"].includes(k) && !(typeof e[k] === "object" && e[k] !== null && !(e[k] instanceof Date) && !Array.isArray(e[k]) && !["family", "education", "training", "employment", "languages", "references"].includes(k)));
const policyOf = async (empNo: string) => (await prisma.$queryRaw<any[]>`select policy_number, insurer, valid_till from hr_medical_policies where employee_id = ${empNo}`)[0] ?? null;

/** Sheet 1: every detail of every employee. Sheet 2: the medical policy and everyone covered by it. */
export async function buildMasterWorkbook(includeExited: boolean): Promise<Buffer> {
  const emps = await people(includeExited);
  const wb = new ExcelJS.Workbook();
  const a = wb.addWorksheet("Employee Master");
  const cols = emps.length ? fields(emps[0]) : [];
  a.columns = cols.map((k) => ({ header: words(k), key: k, width: Math.min(34, Math.max(12, words(k).length + 2)) }));
  for (const e of emps) a.addRow(Object.fromEntries(cols.map((k) => [k, cell(k, e[k])])));
  const b = wb.addWorksheet("Medical Policy");
  b.columns = ["Employee No.", "Employee Name", "Policy number", "Insurer", "Valid till", "Relation", "First name", "Last name", "Contact number", "Date of birth", "Age", "Documents"].map((h, i) => ({ header: h, key: String(i), width: i === 11 ? 40 : 16 }));
  for (const e of emps) {
    const [p, m] = await Promise.all([policyOf(e.EMPNO), listMembers(e.EMPNO)]);
    if (!p && !m.length) continue;
    const head = [e.EMPNO, e.name, p?.policy_number ?? "", p?.insurer ?? "", dmy(p?.valid_till ?? null)];
    if (!m.length) b.addRow([...head]);
    for (const x of m) b.addRow([...head, x.relation, x.firstName, x.lastName, x.phone ?? "", dmy(x.dob), x.age ?? "", x.documents.map((d) => d.type).join(", ")]);
  }
  for (const s of [a, b]) { s.getRow(1).font = { bold: true }; s.views = [{ state: "frozen", ySplit: 1 }]; }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const safe = (s: unknown) => String(s ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\x7E -ÿ]/g, "").trim();
const img = (url?: string | null) => { const m = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(url ?? ""); return m ? { png: /png/i.test(m[1]), bytes: Uint8Array.from(Buffer.from(m[2], "base64")) } : null; };

/** One employee's master data and medical policy as a PDF: label/value lines, flowing onto new pages. */
async function employeePdf(e: Record<string, any>): Promise<Uint8Array> {
  const [p, members] = await Promise.all([policyOf(e.EMPNO), listMembers(e.EMPNO)]);
  const doc = await PDFDocument.create();
  doc.setTitle(`Employee master - ${safe(e.name)}`); doc.setAuthor(`${companyName}`);
  const reg = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595, H = 842, M = 40, INK = rgb(0.12, 0.14, 0.2), MUTED = rgb(0.42, 0.45, 0.52);
  let page: PDFPage = doc.addPage([W, H]), y = H - M;
  const room = (n: number) => { if (y - n < M) { page = doc.addPage([W, H]); y = H - M; } };
  const wrap = (t: string, f: PDFFont, size: number, width: number) => { const out: string[] = []; for (const para of t.split("\n")) { let line = ""; for (const w of para.split(" ")) { const next = line ? line + " " + w : w; if (f.widthOfTextAtSize(next, size) > width && line) { out.push(line); line = w; } else line = next; } out.push(line); } return out; };
  const heading = (t: string) => { room(34); y -= 10; page.drawText(safe(t), { x: M, y, size: 12, font: bold, color: rgb(0.1, 0.27, 0.55) }); y -= 4; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: MUTED }); y -= 14; };
  const pair = (k: string, v: string, x0 = M) => { const lines = wrap(safe(v) || "-", reg, 9.5, 330); room(12 * lines.length + 2); page.drawText(safe(k), { x: x0, y, size: 8.5, font: reg, color: MUTED }); lines.forEach((l, i) => page.drawText(l, { x: x0 + 150, y: y - 12 * i, size: 9.5, font: reg, color: INK })); y -= Math.max(14, 12 * lines.length + 3); };

  page.drawText(safe(e.name), { x: M, y: y - 8, size: 18, font: bold, color: INK });
  page.drawText(`${safe(e.EMPNO)}  |  ${safe(e.designation)}  |  ${safe(e.department)}`, { x: M, y: y - 26, size: 9.5, font: reg, color: MUTED });
  const own = img(e.photoDataUrl);
  if (own) try { const im = own.png ? await doc.embedPng(own.bytes) : await doc.embedJpg(own.bytes); page.drawImage(im, { x: W - M - 60, y: y - 52, width: 60, height: 60 }); } catch { /* optional */ }
  y -= 64;
  heading("Employee master data");
  for (const k of fields(e)) { const v = cell(k, e[k]); if (v) pair(words(k), v); }
  heading("Medical policy");
  pair("Policy number", p?.policy_number ?? ""); pair("Insurer", p?.insurer ?? ""); pair("Valid till", dmy(p?.valid_till ?? null));
  if (!members.length) pair("People covered", "None added");
  for (const m of members) {
    room(86); y -= 6;
    const top = y;
    const ph = img(m.photo);
    if (ph) try { const im = ph.png ? await doc.embedPng(ph.bytes) : await doc.embedJpg(ph.bytes); page.drawImage(im, { x: M, y: top - 64, width: 64, height: 64 }); } catch { /* optional */ }
    else page.drawRectangle({ x: M, y: top - 64, width: 64, height: 64, borderColor: MUTED, borderWidth: 0.5 });
    const x = M + 78;
    page.drawText(safe(`${m.firstName} ${m.lastName}`.trim()) + `  (${safe(m.relation)})`, { x, y: top - 10, size: 11, font: bold, color: INK });
    page.drawText(safe(`Born ${dmy(m.dob) || "-"}   Age ${m.age ?? "-"}   Contact ${m.phone || "-"}`), { x, y: top - 26, size: 9, font: reg, color: INK });
    const docsLine = m.documents.length ? m.documents.map((d) => `${d.type} (${d.filename})`).join(", ") : "No documents";
    wrap("Documents: " + docsLine, reg, 8.5, W - M - x).forEach((l, i) => page.drawText(safe(l), { x, y: top - 40 - 11 * i, size: 8.5, font: reg, color: MUTED }));
    y = top - 74;
  }
  page.drawText(`Generated ${dmy(new Date())}. Aadhaar, PAN and bank account are masked. Pay details are not included.`, { x: M, y: 24, size: 7, font: reg, color: MUTED });
  return doc.save();
}

const clean = (v: string) => v.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() || "file";
const dataUrl = (u: unknown) => { const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(String(u ?? "")); return m ? { ext: m[1] === "jpeg" ? "jpg" : m[1], bytes: Buffer.from(m[2], "base64") } : null; };

/** Puts a file in the folder under a name that is not already taken there. */
function put(folder: JSZip, name: string, bytes: Buffer, taken: Set<string>) {
  const dot = name.lastIndexOf("."), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "";
  let n = name, i = 2;
  while (taken.has(n.toLowerCase())) n = `${base} (${i++})${ext}`;
  taken.add(n.toLowerCase()); folder.file(n, bytes);
}

/** A zip with one folder per employee: the profile PDF, then every document, photo and policy file as its own file. */
export async function buildPack(includeExited: boolean): Promise<Buffer> {
  const zip = new JSZip();
  for (const e of await people(includeExited)) {
    const folder = zip.folder(`${e.EMPNO} - ${clean(safe(e.name)) === "file" ? "Employee" : clean(safe(e.name))}`)!;
    const taken = new Set<string>();
    put(folder, "Employee master and medical policy.pdf", Buffer.from(await employeePdf(e)), taken);

    const photo = dataUrl(e.photoDataUrl);
    if (photo) put(folder, `Profile photo.${photo.ext}`, photo.bytes, taken);

    const docs = await prisma.employeeDocument.findMany({ where: { employeeId: e.EMPNO }, select: { filename: true, storagePath: true, documentType: true } });
    const policy = await prisma.$queryRaw<any[]>`select filename, storage_path from hr_medical_policy_documents where employee_id = ${e.EMPNO}`;
    const members = await listMembers(e.EMPNO);
    const famDocs = await prisma.$queryRaw<any[]>`select member_id, doc_type, filename, storage_path from hr_family_documents where employee_id = ${e.EMPNO}`;

    for (const d of docs) { const b = readFromStorage(d.storagePath); if (b) put(folder, clean(d.filename), b, taken); }
    for (const d of policy) { const b = readFromStorage(d.storage_path); if (b) put(folder, `Medical policy - ${clean(d.filename)}`, b, taken); }
    for (const m of members) {
      const who = clean(`${m.relation} ${m.firstName ?? ""} ${m.lastName ?? ""}`);
      const mp = dataUrl(m.photo);
      if (mp) put(folder, `Family - ${who} - photo.${mp.ext}`, mp.bytes, taken);
      for (const d of famDocs.filter((x) => x.member_id === m.id)) { const b = readFromStorage(d.storage_path); if (b) put(folder, `Family - ${who} - ${clean(d.filename)}`, b, taken); }
    }
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

import prisma from "../prisma/client";
import { uploadToStorage, deleteFromStorage } from "../config/supabase-storage";

export const RELATIONS = ["Father", "Mother", "Wife", "Husband", "Son", "Daughter", "Father-in-law", "Mother-in-law", "Brother", "Sister", "Other"] as const;
export const DOC_TYPES = ["Aadhaar", "PAN", "Birth certificate", "Marriage certificate", "Other"] as const;
export class FamilyError extends Error {}

const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const ageFrom = (dob: string) => { const d = new Date(dob + "T00:00:00Z"), n = new Date(); let a = n.getUTCFullYear() - d.getUTCFullYear(); if (n.getUTCMonth() < d.getUTCMonth() || (n.getUTCMonth() === d.getUTCMonth() && n.getUTCDate() < d.getUTCDate())) a--; return a; };

/** Checks one member's fields and returns clean values; the age comes from the date of birth when there is one. */
export function cleanMember(b: any) {
  const relation = text(b?.relation, 20), first = text(b?.firstName, 60), last = text(b?.lastName, 60);
  if (!(RELATIONS as readonly string[]).includes(relation)) throw new FamilyError("Choose how this person is related to the employee.");
  if (!first) throw new FamilyError("Enter the first name.");
  const phone = text(b?.phone, 15).replace(/[\s-]/g, "") || null;
  if (phone && !/^\+?\d{7,14}$/.test(phone)) throw new FamilyError("The contact number should be digits only, 7 to 14 of them.");
  const dob = text(b?.dob, 10) || null;
  let age: number | null = b?.age === "" || b?.age == null ? null : Number(b.age);
  if (dob) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || isNaN(Date.parse(dob)) || dob > new Date().toISOString().slice(0, 10)) throw new FamilyError("Date of birth is not a valid past date.");
    age = ageFrom(dob);
  }
  if (age != null && (!Number.isInteger(age) || age < 0 || age > 120)) throw new FamilyError("Age should be between 0 and 120.");
  const photo = b?.photo == null || b.photo === "" ? null : String(b.photo);
  if (photo && !(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo) && photo.length <= 400_000)) throw new FamilyError("Choose a JPG, PNG or WebP picture.");
  return { relation, first, last, phone, dob, age, photo };
}

const shape = (m: any, docs: any[]) => ({
  id: m.id, relation: m.relation, firstName: m.first_name, lastName: m.last_name, phone: m.phone, dob: m.dob, age: m.age, photo: m.photo,
  documents: docs.filter((d) => d.member_id === m.id).map((d) => ({ id: d.id, type: d.doc_type, filename: d.filename, url: d.download_url, size: d.size, mimeType: d.mime_type })),
});

export async function listMembers(empNo: string) {
  const members = await prisma.$queryRaw<any[]>`select * from hr_family_members where employee_id = ${empNo} order by created_at`;
  const docs = members.length ? await prisma.$queryRaw<any[]>`select * from hr_family_documents where employee_id = ${empNo} order by created_at` : [];
  return members.map((m) => shape(m, docs));
}

export async function createMember(empNo: string, b: any) {
  const c = cleanMember(b);
  const [{ n }] = await prisma.$queryRaw<{ n: number }[]>`select count(*)::int n from hr_family_members where employee_id = ${empNo}`;
  if (n >= 20) throw new FamilyError("That is the most people one policy can list (20).");
  const [m] = await prisma.$queryRaw<any[]>`insert into hr_family_members (employee_id, relation, first_name, last_name, phone, dob, age, photo) values (${empNo}, ${c.relation}, ${c.first}, ${c.last}, ${c.phone}, ${c.dob}, ${c.age}, ${c.photo}) returning *`;
  return shape(m, []);
}

export async function updateMember(empNo: string, id: string, b: any) {
  const c = cleanMember(b);
  const rows = await prisma.$queryRaw<any[]>`update hr_family_members set relation = ${c.relation}, first_name = ${c.first}, last_name = ${c.last}, phone = ${c.phone}, dob = ${c.dob}, age = ${c.age}, photo = ${c.photo}, updated_at = now() where id = ${id} and employee_id = ${empNo} returning *`;
  if (!rows.length) throw new FamilyError("That person is not on this employee's policy.");
  return rows[0];
}

export async function deleteMember(empNo: string, id: string) {
  const docs = await prisma.$queryRaw<any[]>`select storage_path from hr_family_documents where member_id = ${id} and employee_id = ${empNo}`;
  const gone = await prisma.$executeRaw`delete from hr_family_members where id = ${id} and employee_id = ${empNo}`;
  if (!gone) throw new FamilyError("That person is not on this employee's policy.");
  for (const d of docs) await deleteFromStorage(d.storage_path).catch(() => undefined);
}

export async function addDocument(empNo: string, memberId: string, type: string, file: { buffer: Buffer; originalname: string; mimetype: string }) {
  if (!(DOC_TYPES as readonly string[]).includes(type)) throw new FamilyError("Choose the type of document.");
  const own = await prisma.$queryRaw<any[]>`select id from hr_family_members where id = ${memberId} and employee_id = ${empNo}`;
  if (!own.length) throw new FamilyError("That person is not on this employee's policy.");
  const [{ n }] = await prisma.$queryRaw<{ n: number }[]>`select count(*)::int n from hr_family_documents where member_id = ${memberId}`;
  if (n >= 10) throw new FamilyError("Up to 10 documents per person.");
  const up = await uploadToStorage(file.buffer, file.originalname, file.mimetype, `hrms/family-documents/${empNo}`);
  await prisma.$executeRaw`insert into hr_family_documents (member_id, employee_id, doc_type, filename, storage_path, download_url, size, mime_type) values (${memberId}, ${empNo}, ${type}, ${up.filename}, ${up.storagePath}, ${up.downloadURL}, ${up.size}, ${file.mimetype})`;
}

export async function deleteDocument(empNo: string, docId: string) {
  const rows = await prisma.$queryRaw<any[]>`delete from hr_family_documents where id = ${docId} and employee_id = ${empNo} returning storage_path`;
  if (!rows.length) throw new FamilyError("Document not found.");
  await deleteFromStorage(rows[0].storage_path).catch(() => undefined);
}

// ---- The policy's own document(s), attached by HR and read by the employee ----
export async function listPolicyDocs(empNo: string) {
  const rows = await prisma.$queryRaw<any[]>`select id, filename, download_url, size, mime_type, created_at from hr_medical_policy_documents where employee_id = ${empNo} order by created_at desc`;
  return rows.map((d) => ({ id: d.id, filename: d.filename, url: d.download_url, size: d.size, mimeType: d.mime_type, addedAt: d.created_at }));
}
export async function addPolicyDoc(empNo: string, by: string | null, file: { buffer: Buffer; originalname: string; mimetype: string }) {
  const [{ n }] = await prisma.$queryRaw<{ n: number }[]>`select count(*)::int n from hr_medical_policy_documents where employee_id = ${empNo}`;
  if (n >= 10) throw new FamilyError("Up to 10 policy documents per employee.");
  const up = await uploadToStorage(file.buffer, file.originalname, file.mimetype, `hrms/medical-policy/${empNo}`);
  await prisma.$executeRaw`insert into hr_medical_policy_documents (employee_id, filename, storage_path, download_url, size, mime_type, uploaded_by) values (${empNo}, ${up.filename}, ${up.storagePath}, ${up.downloadURL}, ${up.size}, ${file.mimetype}, ${by})`;
}
export async function deletePolicyDoc(empNo: string, docId: string) {
  const rows = await prisma.$queryRaw<any[]>`delete from hr_medical_policy_documents where id = ${docId} and employee_id = ${empNo} returning storage_path`;
  if (!rows.length) throw new FamilyError("Document not found.");
  await deleteFromStorage(rows[0].storage_path).catch(() => undefined);
}

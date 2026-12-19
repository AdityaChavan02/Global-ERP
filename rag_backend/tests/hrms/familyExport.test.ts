import { describe, it, expect, vi } from "vitest";
import ExcelJS from "exceljs";
import JSZip from "jszip";

const jpeg = "data:image/jpeg;base64," + Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64").toString("base64");
vi.mock("../../src/prisma/client", () => ({ default: {
  employeeDocument: { findMany: async (a: any) => a.where.employeeId === "E1" ? [{ filename: "Aadhaar.pdf", storagePath: "p/aadhaar" }, { filename: "Aadhaar.pdf", storagePath: "p/aadhaar2" }, { filename: "gone.pdf", storagePath: "p/missing" }] : [] },
  employee: { findMany: async () => [{ EMPNO: "E1", name: "Asha Patil", designation: "Engineer", department: "Design", aadhaar: "123456789012", panNo: "ABCDE1234F", bankAccountNumber: "9876543210", dateOfJoining: new Date("2024-04-01"), family: [{ name: "X", relation: "Father" }], photoDataUrl: null, ctcPA: "999999" }, { EMPNO: "E2", name: "Ravi / Kumar", status: "ACTIVE" }] },
  $queryRaw: async (strings: TemplateStringsArray, ...v: any[]) => {
    const q = strings.join("?");
    if (q.includes("hr_medical_policies")) return v[0] === "E1" ? [{ policy_number: "P-1", insurer: "Star", valid_till: "2027-03-31" }] : [];
    if (q.includes("hr_family_members")) return v[0] === "E1" ? [{ id: "m1", relation: "Father", first_name: "Mohan", last_name: "Patil", phone: "9999999999", dob: "1960-01-02", age: 66, photo: null }] : [];
    if (q.includes("hr_family_documents")) return [{ id: "d1", member_id: "m1", doc_type: "Aadhaar", filename: "a.pdf", storage_path: "p/fam", download_url: "/x", size: 1, mime_type: "application/pdf" }];
    if (q.includes("hr_medical_policy_documents")) return v[0] === "E1" ? [{ filename: "policy.pdf", storage_path: "p/policy" }] : [];
    return [];
  } } }));
vi.mock("../../src/config/supabase-storage", () => ({ uploadToStorage: async () => ({}), deleteFromStorage: async () => undefined, readFromStorage: (p: string) => (p === "p/missing" ? null : Buffer.from("file:" + p)) }));

describe("employee downloads", () => {
  it("workbook has the master sheet and a medical sheet; pay and full ids are not in it", async () => {
    const { buildMasterWorkbook } = await import("../../src/services/employeeExport.service");
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await buildMasterWorkbook(false) as any);
    expect(wb.worksheets.map((s) => s.name)).toEqual(["Employee Master", "Medical Policy"]);
    const m = wb.getWorksheet("Employee Master")!, headers = (m.getRow(1).values as any[]).filter(Boolean);
    expect(headers).toContain("Name"); expect(headers).not.toContain("Ctc PA");
    expect(JSON.stringify(m.getSheetValues())).not.toMatch(/123456789012|ABCDE1234F|9876543210/);
    const med = wb.getWorksheet("Medical Policy")!;
    expect(med.rowCount).toBe(2); expect((med.getRow(2).values as any[])).toContain("Mohan");
  });
  it("pack has one folder per employee with a PDF inside", async () => {
    const { buildPack } = await import("../../src/services/employeeExport.service");
    const z = await JSZip.loadAsync(await buildPack(false));
    const names = Object.keys(z.files).filter((n) => !n.endsWith("/"));
    expect(names.filter((n) => n.startsWith("E2"))).toEqual(["E2 - Ravi Kumar/Employee master and medical policy.pdf"]);
    const e1 = names.filter((n) => n.startsWith("E1 - Asha Patil/")).map((n) => n.split("/")[1]).sort();
    // The PDF, each document as its own file (same names kept apart, missing files skipped), the policy file and the family member's document.
    expect(e1).toEqual(["Aadhaar (2).pdf", "Aadhaar.pdf", "Employee master and medical policy.pdf", "Family - Father Mohan Patil - a.pdf", "Medical policy - policy.pdf"]);
    expect(await z.file("E1 - Asha Patil/Aadhaar (2).pdf")!.async("string")).toBe("file:p/aadhaar2");
    expect(Buffer.from(await z.file(names[0])!.async("uint8array")).subarray(0, 4).toString()).toBe("%PDF");
  });
  it("member checks: relation, name, phone, dob, age from dob", async () => {
    const { cleanMember } = await import("../../src/services/medicalFamily.service");
    expect(() => cleanMember({ relation: "Cousin", firstName: "A" })).toThrow(/related/);
    expect(() => cleanMember({ relation: "Father", firstName: "" })).toThrow(/first name/);
    expect(() => cleanMember({ relation: "Father", firstName: "A", phone: "12ab" })).toThrow(/contact/);
    expect(() => cleanMember({ relation: "Father", firstName: "A", dob: "2999-01-01" })).toThrow(/past/);
    const c = cleanMember({ relation: "Son", firstName: " Om ", dob: "2020-01-01", age: 99 });
    expect(c.first).toBe("Om"); expect(c.age).toBeLessThan(10);
    expect(cleanMember({ relation: "Wife", firstName: "S", age: 30 }).age).toBe(30);
  });
});

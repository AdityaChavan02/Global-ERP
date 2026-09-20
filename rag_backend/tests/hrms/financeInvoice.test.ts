import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../../src/app";
import { testPrisma } from "../helpers/testDb";
import { disconnectRlsClient } from "../../src/prisma/rlsClient";
import { setupProjectClusterRls, resetPmgRls } from "../helpers/rlsFixture";

const JWT_SECRET = process.env.JWT_SECRET || "your_very_secret_key_123";
const PA = "FININV-A";
const PB = "FININV-B";
const cookie = (o: Record<string, unknown>) => [`access_token=${jwt.sign({ id: 1, ...o }, JWT_SECRET, { expiresIn: "15m" })}`];

describe("Finance Invoice OCR: /api/finance/invoice/confirm via req.db", () => {
  beforeAll(async () => {
    await testPrisma.projectFinanceRecord.deleteMany({ where: { projectId: { startsWith: "FININV-" } } });
    await testPrisma.pmgProjectAccess.deleteMany({ where: { projectId: { startsWith: "FININV-" } } });
    await testPrisma.pmgProject.deleteMany({ where: { projectId: { startsWith: "FININV-" } } });
    await testPrisma.employee.deleteMany({ where: { EMPNO: { startsWith: "FININV-" } } });
    await testPrisma.employee.create({ data: { EMPNO: "FININV-ENG", name: "Eng" } });
    for (const p of [PA, PB]) {
      await testPrisma.pmgProject.create({ data: { id: `fininv-${p}`, srNo: 1, projectId: p, projectName: p } });
    }
    // ENG: Financials + can_edit on PA only
    await testPrisma.pmgProjectAccess.create({ data: { projectId: PA, employeeId: "FININV-ENG", visibilityLevel: "Financials", canEdit: true, isActive: true, grantedBy: "test" } });
    await setupProjectClusterRls();
  });

  afterAll(async () => {
    await testPrisma.projectFinanceRecord.deleteMany({ where: { projectId: { startsWith: "FININV-" } } });
    await testPrisma.pmgProjectAccess.deleteMany({ where: { projectId: { startsWith: "FININV-" } } });
    await testPrisma.pmgProject.deleteMany({ where: { projectId: { startsWith: "FININV-" } } });
    await testPrisma.employee.deleteMany({ where: { EMPNO: { startsWith: "FININV-" } } });
    await resetPmgRls();
    await disconnectRlsClient();
    await testPrisma.$disconnect();
  });

  const body = (over: Record<string, unknown> = {}) => ({
    projectId: PA, recordType: "BILLING", invoiceNumber: "INV-9", date: "2026-08-01",
    particulars: "Design services", amount: 12345.67, documentUrl: "https://x/y.pdf", ...over,
  });

  it("401 without a token", async () => {
    expect((await request(app).post("/api/finance/invoice/confirm").send(body())).status).toBe(401);
  });

  it("validates recordType and projectId", async () => {
    const c = cookie({ empno: "FININV-ENG", employee_id: "FININV-ENG", role: "EMPLOYEE", department_id: "dept-structural" });
    expect((await request(app).post("/api/finance/invoice/confirm").set("Cookie", c).send(body({ recordType: "NOPE" }))).status).toBe(400);
    expect((await request(app).post("/api/finance/invoice/confirm").set("Cookie", c).send(body({ projectId: undefined }))).status).toBe(400);
    expect((await request(app).post("/api/finance/invoice/confirm").set("Cookie", c).send(body({ amount: "abc" }))).status).toBe(400);
  });

  it("engineer with Financials+can_edit on PA can file a record there", async () => {
    const res = await request(app).post("/api/finance/invoice/confirm")
      .set("Cookie", cookie({ empno: "FININV-ENG", employee_id: "FININV-ENG", role: "EMPLOYEE", department_id: "dept-structural" }))
      .send(body());
    expect(res.status).toBe(201);
    expect(res.body.record.projectId).toBe(PA);
    expect(res.body.record.amount).toBe(12345.67);
    expect(res.body.record.uploadedBy).toBe("FININV-ENG");
  });

  it("the same engineer cannot file against PB (no grant)", async () => {
    const res = await request(app).post("/api/finance/invoice/confirm")
      .set("Cookie", cookie({ empno: "FININV-ENG", employee_id: "FININV-ENG", role: "EMPLOYEE", department_id: "dept-structural" }))
      .send(body({ projectId: PB }));
    expect(res.status).toBe(500);
    expect(await testPrisma.projectFinanceRecord.count({ where: { projectId: PB } })).toBe(0);
  });

  it("Finance department can file against any project", async () => {
    const res = await request(app).post("/api/finance/invoice/confirm")
      .set("Cookie", cookie({ empno: "FININV-FIN", employee_id: "FININV-FIN", role: "EMPLOYEE", department_id: "dept-fin" }))
      .send(body({ projectId: PB, recordType: "COLLECTION", amount: 500 }));
    expect(res.status).toBe(201);
    expect(res.body.record.recordType).toBe("COLLECTION");
  });
});

describe("invoiceOcr.service field normalization", () => {
  afterAll(() => vi.restoreAllMocks());

  it("parses fenced JSON, dd/mm/yyyy dates and comma amounts", async () => {
    const axios = (await import("axios")).default;
    vi.spyOn(axios, "post").mockResolvedValue({
      data: { choices: [{ message: { content: '```json\n{"invoiceNumber":"A/123","date":"05/08/2026","particulars":" Steel supply ","amount":"1,20,000.50"}\n```' } }] },
    } as any);
    process.env.OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || "test-key";
    const { extractInvoiceFields } = await import("../../src/services/invoiceOcr.service");
    const out = await extractInvoiceFields(Buffer.from("x"), "image/png");
    expect(out.invoiceNumber).toBe("A/123");
    expect(out.date).toBe("2026-08-05");
    expect(out.particulars).toBe("Steel supply");
    expect(out.amount).toBe(120000.5);
  });

  it("returns all-null on unparseable model output", async () => {
    const axios = (await import("axios")).default;
    vi.spyOn(axios, "post").mockResolvedValue({ data: { choices: [{ message: { content: "sorry, cannot read this" } }] } } as any);
    const { extractInvoiceFields } = await import("../../src/services/invoiceOcr.service");
    const out = await extractInvoiceFields(Buffer.from("x"), "image/png");
    expect(out).toMatchObject({ invoiceNumber: null, date: null, particulars: null, amount: null });
  });
});

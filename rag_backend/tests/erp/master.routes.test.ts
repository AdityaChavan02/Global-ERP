// Needs ERP_TEST_DB (migration applied). Sign-in is stubbed; this tests validation and persistence of the master routes.
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import express from "express";
import http from "node:http";

const url = process.env.ERP_TEST_DB;
vi.mock("../../src/middleware/authMiddleware", () => ({ authMiddleware: (_q: any, _r: any, n: any) => n() }));
vi.mock("../../src/middleware/rbac", () => ({ requireAuth: (req: any, _r: any, n: any) => { req.user = { id: Number(req.headers["x-user"] ?? 1) }; n(); } }));
vi.mock("../../src/utils/areaAccess", () => ({ requireArea: () => (_q: any, _r: any, n: any) => n() }));
vi.mock("../../src/prisma/client", async () => {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: process.env.ERP_TEST_DB });
  return { default: { $queryRawUnsafe: async (s: string, ...p: any[]) => (await pool.query(s, p)).rows } };
});

const d = url ? describe : describe.skip;
d("erp master routes", () => {
  let server: http.Server, base = "";
  const call = async (method: string, path: string, body?: object, user = 1) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json", "x-user": String(user) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, json: await r.json().catch(() => null) as any };
  };
  beforeAll(async () => {
    const { erpMasterRoutes } = await import("../../src/routes/erpMaster.routes");
    const app = express(); app.use(express.json()); app.use("/m", erpMasterRoutes);
    server = app.listen(0); base = `http://127.0.0.1:${(server.address() as any).port}/m`;
    await call("POST", "/units", { code: "kg" + Date.now() % 1e6, name: "Kilogram", dimension: "mass", to_base: 1000 });
  });
  afterAll(() => server.close());

  it("creates an item and refuses bad input in plain words", async () => {
    const [u] = (await call("GET", "/units")).json;
    const code = "RM" + Date.now() % 1e6;
    const ok = await call("POST", "/items", { code, name: "MS plate 10mm", kind: "material", base_unit_id: u.id, hsn_sac: "7208", gst_rate_bp: 1800 });
    expect(ok.status).toBe(201);
    expect((await call("POST", "/items", { code, name: "dup", kind: "material", base_unit_id: u.id })).status).toBe(409);
    expect((await call("POST", "/items", { code: "X1", name: "n", kind: "wizard", base_unit_id: u.id })).json.error).toMatch(/Kind must be/);
    expect((await call("POST", "/items", { code: "X2", name: "n", kind: "service", tracking: "lot", base_unit_id: u.id })).json.error).toMatch(/service/);
    expect((await call("POST", "/items", { code: "X3", name: "n", kind: "part", base_unit_id: u.id, hsn_sac: "12" })).json.error).toMatch(/HSN/);
    expect((await call("POST", "/items", { code: "X4", name: "n", kind: "part", base_unit_id: "nope" })).json.error).toMatch(/base unit/);
  });

  it("optimistic concurrency and frozen tracking", async () => {
    const [u] = (await call("GET", "/units")).json;
    const { json: { id } } = await call("POST", "/items", { code: "OC" + Date.now() % 1e6, name: "A", kind: "part", base_unit_id: u.id });
    expect((await call("PATCH", `/items/${id}`, { row_version: 1, name: "B" })).status).toBe(200);
    expect((await call("PATCH", `/items/${id}`, { row_version: 1, name: "C" })).status).toBe(409);
    await call("PATCH", `/items/${id}`, { row_version: 2, status: "active" });
    expect((await call("PATCH", `/items/${id}`, { row_version: 3, tracking: "serial" })).json.error).toMatch(/cannot change/);
  });

  it("party GSTIN, PAN match, and maker-checker for suppliers", async () => {
    const t = Date.now() % 1e6;
    expect((await call("POST", "/parties", { code: "P" + t, legal_name: "Acme", is_customer: true, gstin: "27AAPFU0939F1ZW" })).json.error).toMatch(/GSTIN/);
    expect((await call("POST", "/parties", { code: "P" + t, legal_name: "Acme", is_customer: true, gstin: "27AAPFU0939F1ZV", pan: "ABCDE1234F" })).json.error).toMatch(/PAN/);
    const sup = await call("POST", "/parties", { code: "S" + t, legal_name: "Shree Steels", is_supplier: true, pan: "ABCDE1234F" }, 7);
    expect(sup.status).toBe(201);
    expect((await call("POST", `/parties/${sup.json.id}/activate-supplier`, {}, 7)).status).toBe(403);
    expect((await call("POST", `/parties/${sup.json.id}/activate-supplier`, {}, 8)).status).toBe(200);
    expect((await call("POST", "/parties", { code: "N" + t, legal_name: "Nobody" })).json.error).toMatch(/customer, a supplier/);
  });

  it("numbering pattern is validated", async () => {
    expect((await call("POST", "/numbering", { document_type: "po", pattern: "PO-{BAD}-{N}" })).json.error).toMatch(/Unknown numbering token/);
    expect((await call("POST", "/numbering", { document_type: "po", pattern: "PO-nocounter" })).status).toBe(400);
    expect((await call("POST", "/numbering", { document_type: "po" + Date.now() % 1e6, pattern: "PO/{FY}/{N:4}", gapless: true })).status).toBe(201);
  });
});

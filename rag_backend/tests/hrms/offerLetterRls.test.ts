import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { readFileSync } from "fs";
import { join } from "path";
import { Client } from "pg";
import app from "../../src/app";
import { testPrisma } from "../helpers/testDb";
import { disconnectRlsClient } from "../../src/prisma/rlsClient";

/**
 * /api/offer-letters now runs through req.db. requireHrDepartment still
 * gates the route; RLS (OfferLetter policy = rls.is_hr()) is the backstop.
 */
const JWT_SECRET = process.env.JWT_SECRET || "your_very_secret_key_123";
const cookie = (o: Record<string, unknown>) => [`access_token=${jwt.sign({ id: 1, ...o }, JWT_SECRET, { expiresIn: "15m" })}`];

async function applyEmployeeCluster() {
  const helpers = readFileSync(join(__dirname, "..", "..", "prisma", "rls", "generated", "00_helpers.sql"), "utf8");
  const emp = readFileSync(join(__dirname, "..", "..", "prisma", "rls", "generated", "02_employee.sql"), "utf8").split("/* =")[0];
  const c = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  await c.connect();
  try { await c.query(helpers); await c.query(emp); } finally { await c.end(); }
}

describe("/api/offer-letters via req.db", () => {
  beforeAll(async () => {
    if (!process.env.RLS_DATABASE_URL) throw new Error("RLS_DATABASE_URL required");
    await testPrisma.offerLetter.deleteMany({ where: { candidate_email: { contains: "olrls" } } });
    await testPrisma.offerLetter.create({
      data: { candidate_name: "OLRLS Cand", candidate_email: "olrls@x.test", department: "Sales", designation: "AE", annual_ctc: "900000", joining_date: "2026-10-01" },
    });
    await applyEmployeeCluster();
  });

  afterAll(async () => {
    await testPrisma.offerLetter.deleteMany({ where: { candidate_email: { contains: "olrls" } } });
    await disconnectRlsClient();
    await testPrisma.$disconnect();
  });

  it("401 without a token", async () => {
    expect((await request(app).get("/api/offer-letters")).status).toBe(401);
  });

  it("403 for a non-HR user", async () => {
    const res = await request(app).get("/api/offer-letters")
      .set("Cookie", cookie({ role: "EMPLOYEE", department_id: "dept-sales", empno: "E1", employee_id: "E1" }));
    expect(res.status).toBe(403);
  });

  it("an HR-department user can list offer letters", async () => {
    const res = await request(app).get("/api/offer-letters")
      .set("Cookie", cookie({ role: "HR", department_id: "dept-hr", empno: "HR1", employee_id: "HR1" }));
    expect(res.status).toBe(200);
    expect(res.body.data.some((l: any) => l.candidate_email === "olrls@x.test")).toBe(true);
  });
});

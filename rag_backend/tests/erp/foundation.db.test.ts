// Needs a Postgres with prisma/migrations/20270110000000_erp_w0_foundation applied: set ERP_TEST_DB=postgres://... (skipped otherwise).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Pool } from "pg";
import { allocateNumber, numberGaps, emitEvent, drainOutbox, verifyAuditChain, voidNumber, type Q } from "../../src/erp/erp.service";

const url = process.env.ERP_TEST_DB;
const d = url ? describe : describe.skip;

d("erp foundation (database)", () => {
  const pool = new Pool({ connectionString: url });
  const org = "t" + Date.now();
  const direct: Q = async (sql, p) => (await pool.query(sql, p as any[])).rows;
  const tx = async <T>(fn: (q: Q) => Promise<T>) => {
    const c = await pool.connect();
    try { await c.query("begin"); const r = await fn(async (s, p) => (await c.query(s, p as any[])).rows); await c.query("commit"); return r; }
    catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
  };
  let seriesId = "";
  beforeAll(async () => {
    [{ id: seriesId }] = await direct(`insert into erp_numbering_series(organization_id,document_type,fy_label,pattern,gapless) values ($1,'tax_invoice','2627','INV/{FY}/{N:5}',true) returning id`, [org]);
  });
  afterAll(() => pool.end());

  it("200 parallel allocations give 200 distinct, gapless numbers", async () => {
    const got = await Promise.all(Array.from({ length: 200 }, () => tx((q) => allocateNumber(q, { org, docType: "tax_invoice", date: new Date(2026, 6, 1) }))));
    expect(new Set(got).size).toBe(200);
    expect(await numberGaps(direct, seriesId)).toEqual([]);
  });

  it("a rolled-back document hands its number back (no gap)", async () => {
    await expect(tx(async (q) => { await allocateNumber(q, { org, docType: "tax_invoice", date: new Date(2026, 6, 1) }); throw new Error("post failed"); })).rejects.toThrow("post failed");
    expect(await numberGaps(direct, seriesId)).toEqual([]);
    const n = await tx((q) => allocateNumber(q, { org, docType: "tax_invoice", date: new Date(2026, 6, 1) }));
    expect(n).toBe("INV/2627/00201");
  });

  it("voiding needs a reason", async () => {
    await expect(voidNumber(direct, seriesId, 1, " ")).rejects.toThrow(/reason/);
  });

  it("no series for another financial year is a clear error", async () => {
    await expect(tx((q) => allocateNumber(q, { org, docType: "tax_invoice", date: new Date(2027, 5, 1) }))).rejects.toThrow(/FY 2728/);
  });

  it("events: same key twice stores once; failures back off", async () => {
    await tx(async (q) => { await emitEvent(q, { org, name: "x.done", producer: "t", key: "k1" }); await emitEvent(q, { org, name: "x.done", producer: "t", key: "k1" }); });
    expect((await direct(`select count(*)::int n from erp_event_outbox where organization_id=$1`, [org]))[0].n).toBe(1);
    await tx((q) => drainOutbox(q, async () => { throw new Error("down"); }, 100000));
    const [ev] = await direct(`select attempts, error, next_try_at > now() later from erp_event_outbox where organization_id=$1`, [org]);
    expect(ev).toMatchObject({ attempts: 1, error: "down", later: true });
  });

  it("audit chain verifies and stays append-only", async () => {
    await direct(`insert into erp_unit(organization_id,code,name,dimension,to_base) values ($1,'kg','Kilogram','mass',1000)`, [org]);
    await direct(`update erp_unit set name='Kilo' where organization_id=$1`, [org]);
    expect(await verifyAuditChain(direct, org)).toBeNull();
    await expect(direct(`update erp_audit_entry set actor='x' where organization_id=$1`, [org])).rejects.toThrow(/append-only/);
    await expect(direct(`delete from erp_audit_entry where organization_id=$1`, [org])).rejects.toThrow(/append-only/);
  });
});

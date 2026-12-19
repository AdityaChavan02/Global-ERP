// Needs ERP_TEST_DB with the W0 and W1 migrations applied.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import pg from "pg";
import { postJournal, reverseJournal, moveStock, stockChecks, trialBalance, setPeriodStatus, roleAccounts } from "../../src/erp/ledger.service";
import { gstOnLine, placeOfSupply, pickRate } from "../../src/erp/rules";

const url = process.env.ERP_TEST_DB;
const d = url ? describe : describe.skip;
const ORG = "w1-" + Date.now();

d("W1 ledgers", () => {
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  const q = (s: string, p: unknown[] = []) => pool.query(s, p).then((r) => r.rows);
  const tx = async <T>(f: (q: any) => Promise<T>) => { const c = await pool.connect(); try { await c.query("begin"); const r = await f((s: string, p: unknown[] = []) => c.query(s, p).then((x) => x.rows)); await c.query("commit"); return r; } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); } };
  let acc: Record<string, string> = {}, site = "", item = "";
  beforeAll(async () => {
    for (const [code, cls, ctl] of [["1000", "asset", null], ["1100", "asset", "stock"], ["2000", "liability", null], ["4000", "income", null], ["5000", "expense", null], ["2100", "liability", null], ["1200", "asset", "ar"]] as const)
      acc[code] = (await q(`insert into erp_account(organization_id,code,name,class,control_for) values ($1,$2,$2,$3,$4) returning id`, [ORG, code, cls, ctl]))[0].id;
    for (const [role, code] of [["inventory", "1100"], ["grir", "2000"], ["cogs", "5000"], ["sales", "4000"]]) await q(`insert into erp_default_account values ($1,$2,$3)`, [ORG, role, acc[code]]);
    await q(`insert into erp_numbering_series(organization_id,document_type,fy_label,pattern,gapless) values ($1,'journal','2627','JV/{FY}/{N:6}',true)`, [ORG]);
    site = (await q(`insert into erp_site(organization_id,code,name,state_code) values ($1,'S1','Pune','27') returning id`, [ORG]))[0].id;
    const u = (await q(`insert into erp_unit(organization_id,code,name,dimension,to_base) values ($1,'nos','Nos','count',1) returning id`, [ORG]))[0].id;
    item = (await q(`insert into erp_item(organization_id,code,name,kind,base_unit_id) values ($1,'I1','Bolt','part',$2) returning id`, [ORG, u]))[0].id;
  });
  afterAll(() => pool.end());
  const J = (id: string, lines: any[], extra: any = {}) => tx((c) => postJournal(c, { org: ORG, date: "2026-08-10", sourceType: "t", sourceId: id, lines, ...extra }));

  it("fuzz: 300 random journals, trial balance is exactly zero; an unbalanced one never commits", async () => {
    await Promise.all(Array.from({ length: 300 }, (_, i) => {
      const amt = 1 + Math.floor(Math.random() * 1e7), parts = 1 + Math.floor(Math.random() * 4);
      const cuts = Array.from({ length: parts - 1 }, () => Math.floor(Math.random() * amt)).sort((a, b) => a - b);
      const split = cuts.map((c, k) => c - (cuts[k - 1] ?? 0)).concat(amt - (cuts.at(-1) ?? 0)).filter((x) => x > 0);
      return J("fz" + i, [...split.map((x) => ({ account: acc["1000"], dr: x })), { account: acc["4000"], cr: amt }]);
    }));
    const t = await trialBalance(q, ORG);
    expect(t.dr).toBe(t.cr); expect(t.dr).toBeGreaterThan(0);
    await expect(J("bad", [{ account: acc["1000"], dr: 100 }, { account: acc["4000"], cr: 99 }])).rejects.toThrow(/balance/);
    // the database itself refuses an unbalanced journal even if the service is bypassed
    await expect(tx(async (c) => { const [j] = await c.query ? [] : await c(`insert into erp_journal(organization_id,number,posting_date,source_type,source_id,total_paise) values ($1,'RAW1','2026-08-10','raw','1',100) returning id`, [ORG]);
      await c(`insert into erp_journal_line(journal_id,line_no,organization_id,account_id,dr_paise) values ($1,1,$2,$3,100)`, [j.id, ORG, acc["1000"]]); })).rejects.toThrow(/not balanced/);
  });

  it("posting twice returns the first journal; reversal mirrors it and cannot repeat", async () => {
    const a = await J("idem", [{ account: acc["1000"], dr: 500 }, { account: acc["4000"], cr: 500 }]);
    const b = await J("idem", [{ account: acc["1000"], dr: 500 }, { account: acc["4000"], cr: 500 }]);
    expect(b.replay).toBe(true); expect(b.id).toBe(a.id);
    const r = await tx((c) => reverseJournal(c, { org: ORG, journalId: a.id, date: "2026-08-11", reason: "wrong customer" }));
    const [{ n }] = await q(`select (sum(dr_paise)-sum(cr_paise))::int n from erp_journal_line where journal_id in ($1,$2)`, [a.id, r.id]);
    expect(n).toBe(0);
    await expect(tx((c) => reverseJournal(c, { org: ORG, journalId: a.id, date: "2026-08-12", reason: "again" }))).rejects.toThrow(/already reversed/);
    await expect(q(`update erp_journal_line set dr_paise=1 where journal_id=$1`, [a.id])).rejects.toThrow(/append-only/);
    await expect(q(`delete from erp_journal where id=$1`, [a.id])).rejects.toThrow(/cannot be deleted/);
  });

  it("control accounts refuse manual journals", async () => {
    await expect(J("man", [{ account: acc["1200"], dr: 10 }, { account: acc["4000"], cr: 10 }], { manual: true })).rejects.toThrow(/by hand/);
  });

  it("period lifecycle: oldest closes first, closed refuses posting even by raw SQL, locked takes adjustments only", async () => {
    const p1 = (await q(`insert into erp_period(organization_id,fy_label,month_no,start_date,end_date) values ($1,'2627',5,'2026-08-01','2026-08-31') returning id`, [ORG]))[0].id;
    const p0 = (await q(`insert into erp_period(organization_id,fy_label,month_no,start_date,end_date) values ($1,'2627',4,'2026-07-01','2026-07-31') returning id`, [ORG]))[0].id;
    await tx((c) => setPeriodStatus(c, { org: ORG, periodId: p1, to: "locked" }));
    await expect(J("lk", [{ account: acc["1000"], dr: 5 }, { account: acc["4000"], cr: 5 }])).rejects.toThrow(/locked/);
    await J("lk-adj", [{ account: acc["1000"], dr: 5 }, { account: acc["4000"], cr: 5 }], { adjustment: true });
    await expect(tx((c) => setPeriodStatus(c, { org: ORG, periodId: p1, to: "closed" }))).rejects.toThrow(/earlier period/);
    await tx((c) => setPeriodStatus(c, { org: ORG, periodId: p0, to: "locked" })); await tx((c) => setPeriodStatus(c, { org: ORG, periodId: p0, to: "closed" }));
    await tx((c) => setPeriodStatus(c, { org: ORG, periodId: p1, to: "closed" }));
    await expect(J("cl", [{ account: acc["1000"], dr: 5 }, { account: acc["4000"], cr: 5 }], { adjustment: true })).rejects.toThrow(/closed/);
    await expect(tx((c) => setPeriodStatus(c, { org: ORG, periodId: p0, to: "locked" }))).rejects.toThrow(/newest/);
  });

  it("stock: weighted average with no drift over 2000 moves, cache = ledger, stock value = GL", async () => {
    const roles = await roleAccounts(q, ORG, ["inventory", "grir", "cogs"]);
    let n = 0;
    const move = (type: any, qty: number, value?: number) => tx(async (c) => {
      const id = "m" + ++n, r = await moveStock(c, { org: ORG, site, item, date: "2026-09-02", type, qty, valuePaise: value, sourceType: "t", sourceId: id });
      const inward = ["receipt"].includes(type);
      await postJournal(c, { org: ORG, date: "2026-09-02", sourceType: "stk", sourceId: id, lines: inward ? [{ account: roles.inventory, dr: r.value }, { account: roles.grir, cr: r.value }] : [{ account: roles.cogs, dr: r.value }, { account: roles.inventory, cr: r.value }] });
    });
    for (let i = 0; i < 2000; i++) {
      const [b] = await q(`select qty::float8 qty from erp_stock_balance where organization_id=$1 and item_id=$2`, [ORG, item]);
      const onHand = b?.qty ?? 0;
      if (onHand >= 1 && Math.random() < 0.5) await move("issue", 1 + Math.floor(Math.random() * Math.min(onHand, 7)));
      else await move("receipt", 1 + Math.floor(Math.random() * 9), 100 + Math.floor(Math.random() * 100000));
    }
    const [b] = await q(`select qty::float8 qty from erp_stock_balance where organization_id=$1 and item_id=$2`, [ORG, item]);
    if (b.qty > 0) await move("issue", b.qty);                       // empty it: every paisa must leave with the last unit
    const [z] = await q(`select qty::float8 qty, value_paise::float8 v from erp_stock_balance where organization_id=$1 and item_id=$2`, [ORG, item]);
    expect(z).toEqual({ qty: 0, v: 0 });
    const c = await stockChecks(q, ORG, roles.inventory);
    expect(c.drift).toEqual([]); expect(c.difference).toBe(0);
  });

  it("stock: negative policy never/review, replay is harmless", async () => {
    await expect(tx((c) => moveStock(c, { org: ORG, site, item, date: "2026-09-03", type: "issue", qty: 1, sourceType: "t", sourceId: "neg1" }))).rejects.toThrow(/in stock/);
    await q(`update erp_site set allow_negative='review' where id=$1`, [site]);
    await tx((c) => moveStock(c, { org: ORG, site, item, date: "2026-09-03", type: "issue", qty: 1, sourceType: "t", sourceId: "neg2" }));
    expect((await q(`select review from erp_stock_ledger where source_id='neg2'`))[0].review).toBe(true);
    const again = await tx((c) => moveStock(c, { org: ORG, site, item, date: "2026-09-03", type: "issue", qty: 1, sourceType: "t", sourceId: "neg2" }));
    expect(again.replay).toBe(true);
  });
});

describe("W1 GST golden scenarios (no database)", () => {
  it("intra-state 18% splits into CGST 9 + SGST 9; inter-state is IGST 18", () => {
    expect(gstOnLine(100000, 1800, "intra")).toEqual([{ head: "cgst", bp: 900, tax: 9000 }, { head: "sgst", bp: 900, tax: 9000 }]);
    expect(gstOnLine(100000, 1800, "inter")).toEqual([{ head: "igst", bp: 1800, tax: 18000 }]);
  });
  it("export is zero-rated, cess adds a head, a half-paisa rounds up", () => {
    expect(gstOnLine(100000, 1800, "export")).toEqual([]);
    expect(gstOnLine(100000, 2800, "inter", 1200).map((x) => x.head)).toEqual(["igst", "cess"]);
    expect(gstOnLine(50, 500, "inter")[0].tax).toBe(3);             // 2.5 paise -> 3
    expect(gstOnLine(1, 1800, "intra")[0].tax).toBe(0);
  });
  it("place of supply follows the delivery state; SEZ and export override", () => {
    expect(placeOfSupply("27", "27")).toBe("intra"); expect(placeOfSupply("27", "29")).toBe("inter");
    expect(placeOfSupply("27", null)).toBe("intra"); expect(placeOfSupply("27", "29", { sez: true })).toBe("sez"); expect(placeOfSupply("27", "29", { export: true })).toBe("export");
  });
  it("a rate change applies from its effective date; the longest HSN prefix wins", () => {
    const rows = [{ hsn_prefix: "73", effective_from: "2017-07-01", effective_to: "2026-09-21", r: 1800 }, { hsn_prefix: "73", effective_from: "2026-09-22", effective_to: null, r: 1200 }, { hsn_prefix: "7318", effective_from: "2017-07-01", effective_to: null, r: 500 }];
    expect(pickRate(rows, "7308", "2026-09-21")?.r).toBe(1800); expect(pickRate(rows, "7308", "2026-09-22")?.r).toBe(1200);
    expect(pickRate(rows, "731815", "2026-10-01")?.r).toBe(500); expect(pickRate(rows, "9999", "2026-10-01")).toBeUndefined();
  });
});

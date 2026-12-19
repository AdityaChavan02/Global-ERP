import { Router, Request, Response, NextFunction } from "express";
import { createHash, randomBytes } from "node:crypto";
import prisma from "../prisma/client";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, HrmsRequest } from "../middleware/rbac";
import { requireArea } from "../utils/areaAccess";
import { createRateLimiter } from "../middleware/rateLimit";
import { AuditService } from "../services/audit.service";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";

/**
 * Tally connection. The agent on the customer's PC dials out; nothing here ever calls into Tally.
 * People manage it with the "erp_modules" grant; the agent proves itself with its own key.
 *   phase 1: pairing + heartbeat   phase 2: records the agent reads   phase 3: approved entries sent back to Tally
 */
const KINDS = ["Group", "Ledger", "StockGroup", "StockCategory", "StockItem", "Unit", "Godown", "CostCategory", "CostCentre", "Currency", "VoucherType", "Budget", "Voucher"];
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const staff = [authMiddleware, requireAuth, requireArea("erp_modules")];

export const tallyAdminRoutes = Router();

// What the screen shows: each agent, and whether it has reported in lately.
tallyAdminRoutes.get("/status", ...staff, async (_req, res) => {
  const rows = await prisma.$queryRaw<any[]>`select id, name, created_at, last_seen_at, revoked_at, status from erp_tally_agent where organization_id = ${DEFAULT_ORG_ID} order by created_at desc`;
  res.json(rows);
});
// A one-time code, good for 10 minutes, typed into the agent.
tallyAdminRoutes.post("/pairing", ...staff, async (req: HrmsRequest, res) => {
  const code = randomBytes(4).toString("hex").toUpperCase(); // 8 characters
  const expires = new Date(Date.now() + 10 * 60_000);
  await prisma.$executeRaw`insert into erp_tally_pairing (organization_id, code_hash, created_by, expires_at) values (${DEFAULT_ORG_ID}, ${sha(code)}, ${req.user?.id ?? null}, ${expires})`;
  AuditService.logAction({ userId: req.user?.id, action: "Tally agent pairing code created", moduleName: "ERP.Tally", entityType: "TallyAgent" }).catch(() => undefined);
  res.json({ code, expiresAt: expires });
});

// What the Tally data screen reads: companies with a count of each kind, then pages of one kind.
tallyAdminRoutes.get("/data/summary", ...staff, async (_req, res) => {
  const rows = await prisma.$queryRaw<any[]>`select company, kind, count(*)::int as n, max(changed_at) as changed from erp_tally_record where organization_id = ${DEFAULT_ORG_ID} and deleted_at is null group by company, kind order by company, kind`;
  res.json(rows);
});
tallyAdminRoutes.get("/data/:kind", ...staff, async (req, res) => {
  const kind = String(req.params.kind), company = String(req.query.company ?? "");
  if (!KINDS.includes(kind) || !company) return res.status(400).json({ error: "Pick a company and a kind." });
  const q = `%${String(req.query.q ?? "").slice(0, 80)}%`, limit = Math.min(+String(req.query.limit ?? 50) || 50, 200), offset = Math.max(+String(req.query.offset ?? 0) || 0, 0);
  const rows = await prisma.$queryRaw<any[]>`select guid, name, voucher_date, payload, changed_at from erp_tally_record where organization_id = ${DEFAULT_ORG_ID} and company = ${company} and kind = ${kind} and deleted_at is null and (name ilike ${q} or payload->'NARRATION'->>'_' ilike ${q} or payload->'PARTYLEDGERNAME'->>'_' ilike ${q})
    order by voucher_date desc nulls last, name limit ${limit} offset ${offset}`;
  const total = (await prisma.$queryRaw<{ n: number }[]>`select count(*)::int n from erp_tally_record where organization_id = ${DEFAULT_ORG_ID} and company = ${company} and kind = ${kind} and deleted_at is null and (name ilike ${q} or payload->'NARRATION'->>'_' ilike ${q} or payload->'PARTYLEDGERNAME'->>'_' ilike ${q})`)[0].n;
  res.json({ total, rows });
});

// ── Sending to Tally ──
export const ROLES = [["salary_expense", "Salary expense"], ["pf_payable", "PF payable"], ["esi_payable", "ESI payable"], ["pt_payable", "Professional tax payable"], ["salary_payable", "Salary payable"]] as const;
const SELF_APPROVE_LIMIT = 100000; // above this, someone other than the requester must approve

const ledgerNames = async (company: string) =>
  new Set((await prisma.$queryRaw<{ name: string }[]>`select name from erp_tally_record where organization_id = ${DEFAULT_ORG_ID} and company = ${company} and kind = 'Ledger' and deleted_at is null`).map((l) => l.name));

tallyAdminRoutes.get("/mapping", ...staff, async (req, res) => {
  const company = String(req.query.company ?? "");
  const rows = await prisma.$queryRaw<{ role: string; ledger: string }[]>`select role, ledger from erp_tally_mapping where organization_id = ${DEFAULT_ORG_ID} and company = ${company}`;
  res.json({ roles: ROLES.map(([role, label]) => ({ role, label, ledger: rows.find((r) => r.role === role)?.ledger ?? "" })), ledgers: [...(await ledgerNames(company))].sort() });
});
tallyAdminRoutes.put("/mapping", ...staff, async (req: HrmsRequest, res) => {
  const company = String(req.body?.company ?? ""), map = req.body?.map ?? {};
  const known = await ledgerNames(company);
  for (const [role] of ROLES) {
    const ledger = String(map[role] ?? "");
    if (!ledger) continue;
    if (!known.has(ledger)) return res.status(400).json({ error: `"${ledger}" is not a ledger in ${company}.` });
    await prisma.$executeRaw`insert into erp_tally_mapping (organization_id, company, role, ledger) values (${DEFAULT_ORG_ID}, ${company}, ${role}, ${ledger}) on conflict (organization_id, company, role) do update set ledger = excluded.ledger`;
  }
  AuditService.logAction({ userId: req.user?.id, action: "Tally ledger mapping changed", moduleName: "ERP.Tally", entityType: "TallyMapping" }).catch(() => undefined);
  res.json({ ok: true });
});

/** Turns a request (salary, payment or receipt) into plain journal entries, checked against the company's ledgers. */
async function buildSpec(company: string, b: any): Promise<{ spec?: any; problems: string[] }> {
  const problems: string[] = [];
  const num = (v: unknown) => Math.round((+String(v ?? 0) || 0) * 100) / 100;
  const map = Object.fromEntries((await prisma.$queryRaw<{ role: string; ledger: string }[]>`select role, ledger from erp_tally_mapping where organization_id = ${DEFAULT_ORG_ID} and company = ${company}`).map((r) => [r.role, r.ledger]));
  let entries: { ledger: string; amount: number; costCentres?: Record<string, number> }[] = [], date = "", narration = "", vtype = "Journal", key = String(b.key ?? "").trim();
  if (b.type === "salary") {
    if (!/^\d{4}-\d{2}$/.test(b.month ?? "")) problems.push("Month must look like 2026-12.");
    const [y, m] = String(b.month).split("-").map(Number), last = new Date(y, m, 0).getDate();
    date = `${y}${String(m).padStart(2, "0")}${last}`; narration = `Salary for ${b.month}`; key ||= `salary:${b.month}`;
    const gross = num(b.gross), pf = num(b.pf), esi = num(b.esi), pt = num(b.pt), net = num(gross - pf - esi - pt);
    for (const [role, label] of ROLES) if (!map[role]) problems.push(`Set the ledger for "${label}" first (Ledger mapping).`);
    const dep: Record<string, number> = {};
    for (const [k, v] of Object.entries(b.departments ?? {})) if (num(v)) dep[k] = num(v);
    if (Object.keys(dep).length && Math.abs(Object.values(dep).reduce((a, v) => a + v, 0) - gross) > 0.005) problems.push("Department amounts must add up to the gross salary.");
    if (gross <= 0) problems.push("Gross salary must be more than zero.");
    entries = [{ ledger: map.salary_expense, amount: gross, costCentres: dep }, ...(pf ? [{ ledger: map.pf_payable, amount: -pf }] : []), ...(esi ? [{ ledger: map.esi_payable, amount: -esi }] : []), ...(pt ? [{ ledger: map.pt_payable, amount: -pt }] : []), { ledger: map.salary_payable, amount: -net }];
  } else if (b.type === "payment" || b.type === "receipt") {
    const d = b.type === "payment" ? 1 : -1, amt = num(b.amount);
    if (!/^\d{8}$/.test(b.date ?? "")) problems.push("Date must be YYYYMMDD.");
    date = String(b.date ?? "");
    vtype = b.type === "payment" ? "Payment" : "Receipt";
    narration = String(b.narration ?? `${b.type} ${b.party}`).slice(0, 200);
    if (amt <= 0) problems.push("Amount must be more than zero.");
    entries = [{ ledger: String(b.party ?? ""), amount: d * amt }, { ledger: String(b.bank ?? ""), amount: -d * amt }];
    key ||= `${b.type}:${date}:${amt}:${String(b.party ?? "").replace(/[^\w]+/g, "-").slice(0, 20)}`;
  } else problems.push("Unknown kind of entry.");
  const known = await ledgerNames(company);
  for (const l of entries) if (!l.ledger || !known.has(l.ledger)) problems.push(`Ledger "${l.ledger ?? ""}" does not exist in ${company}.`);
  if (Math.abs(entries.reduce((a, l) => a + l.amount, 0)) > 0.005) problems.push("The entries do not balance.");
  if (!/^[\w:.-]{3,80}$/.test(key)) problems.push("Reference key is not valid.");
  return { problems, spec: problems.length ? undefined : { key, date, narration, vtype, entries } };
}
// Preview: checks and shows the entries, stores nothing.
tallyAdminRoutes.post("/outbox/preview", ...staff, async (req, res) => {
  const company = String(req.body?.company ?? "");
  const { spec, problems } = await buildSpec(company, req.body ?? {});
  const dup = spec ? (await prisma.$queryRaw<{ status: string }[]>`select status from erp_tally_outbox where organization_id = ${DEFAULT_ORG_ID} and key = ${spec.key}`)[0] : undefined;
  res.json({ spec, problems: dup ? [...problems, `Already requested (${dup.status}).`] : problems });
});
tallyAdminRoutes.post("/outbox", ...staff, async (req: HrmsRequest, res) => {
  const company = String(req.body?.company ?? "");
  const { spec, problems } = await buildSpec(company, req.body ?? {});
  if (!spec) return res.status(400).json({ error: problems.join(" ") });
  const total = spec.entries.reduce((a: number, l: any) => a + Math.max(0, l.amount), 0);
  const ins = await prisma.$executeRaw`insert into erp_tally_outbox (organization_id, company, key, spec, total, requested_by) values (${DEFAULT_ORG_ID}, ${company}, ${spec.key}, ${JSON.stringify(spec)}::jsonb, ${total}, ${req.user?.id ?? null}) on conflict (organization_id, key) do nothing`;
  if (!ins) return res.status(409).json({ error: "That entry was already requested." });
  AuditService.logAction({ userId: req.user?.id, action: "Tally entry requested", moduleName: "ERP.Tally", entityType: "TallyOutbox", newValue: { key: spec.key, total } }).catch(() => undefined);
  res.json({ ok: true });
});
tallyAdminRoutes.get("/outbox", ...staff, async (_req, res) => {
  res.json(await prisma.$queryRaw<any[]>`select id, company, key, spec, total, status, requested_by, approved_by, tally_guid, error, created_at, sent_at from erp_tally_outbox where organization_id = ${DEFAULT_ORG_ID} order by created_at desc limit 100`);
});
tallyAdminRoutes.post("/outbox/:id/decide", ...staff, async (req: HrmsRequest, res) => {
  const id = String(req.params.id), approve = req.body?.approve === true, me = req.user?.id ?? null;
  const row = (await prisma.$queryRaw<{ total: number; requested_by: number | null }[]>`select total, requested_by from erp_tally_outbox where id = ${id} and organization_id = ${DEFAULT_ORG_ID} and status = 'pending_approval'`)[0];
  if (!row) return res.status(404).json({ error: "Nothing waiting for approval with that id." });
  if (approve && row.total > SELF_APPROVE_LIMIT && row.requested_by === me) return res.status(403).json({ error: `Entries above Rs ${SELF_APPROVE_LIMIT.toLocaleString("en-IN")} must be approved by someone other than the person who requested them.` });
  await prisma.$executeRaw`update erp_tally_outbox set status = ${approve ? "approved" : "rejected"}, approved_by = ${me}, decided_at = now() where id = ${id}`;
  AuditService.logAction({ userId: req.user?.id, action: approve ? "Tally entry approved" : "Tally entry rejected", moduleName: "ERP.Tally", entityType: "TallyOutbox", entityId: id }).catch(() => undefined);
  res.json({ ok: true });
});

tallyAdminRoutes.delete("/agents/:id", ...staff, async (req: HrmsRequest, res) => {
  await prisma.$executeRaw`update erp_tally_agent set revoked_at = now() where id = ${String(req.params.id)} and organization_id = ${DEFAULT_ORG_ID} and revoked_at is null`;
  AuditService.logAction({ userId: req.user?.id, action: "Tally agent revoked", moduleName: "ERP.Tally", entityType: "TallyAgent", entityId: String(req.params.id) }).catch(() => undefined);
  res.json({ ok: true });
});

// ── The agent on the customer's PC (its own key, no user sign-in) ──
export const tallyAgentRoutes = Router();
const slow = createRateLimiter({ windowMs: 10 * 60_000, max: 20 }); // guessing the code is not worth it
tallyAgentRoutes.post("/pair", slow, async (req: Request, res: Response) => {
  const code = String(req.body?.code ?? "").trim().toUpperCase();
  const name = String(req.body?.name ?? "Tally agent").slice(0, 80);
  const used = await prisma.$queryRaw<{ organization_id: string }[]>`update erp_tally_pairing set used_at = now() where code_hash = ${sha(code)} and used_at is null and expires_at > now() returning organization_id`;
  if (!used.length) return res.status(400).json({ error: "That code is wrong or has expired." });
  const key = randomBytes(32).toString("hex");
  await prisma.$executeRaw`insert into erp_tally_agent (organization_id, name, key_hash) values (${used[0].organization_id}, ${name}, ${sha(key)})`;
  res.json({ key }); // shown once; only its hash is kept
});
const agentAuth = async (req: Request, res: Response, next: NextFunction) => {
  const key = (req.headers.authorization ?? "").replace(/^Bearer /, "");
  const a = key ? (await prisma.$queryRaw<{ id: string }[]>`select id from erp_tally_agent where key_hash = ${sha(key)} and revoked_at is null`)[0] : undefined;
  if (!a) return res.status(401).json({ error: "Agent not recognised." });
  (req as any).agentId = a.id;
  next();
};
tallyAgentRoutes.post("/heartbeat", agentAuth, async (req, res) => {
  const b = req.body ?? {};
  const status = { tallyUp: !!b.tallyUp, companies: Array.isArray(b.companies) ? b.companies.slice(0, 20).map((c: unknown) => String(c).slice(0, 120)) : [], version: String(b.version ?? "").slice(0, 20), error: b.error ? String(b.error).slice(0, 300) : null };
  await prisma.$executeRaw`update erp_tally_agent set last_seen_at = now(), status = ${JSON.stringify(status)}::jsonb where id = ${(req as any).agentId}`;
  // Approved entries for the companies this agent can see are handed over here; the agent reports each result back.
  const open = status.companies;
  const jobs = open.length ? await prisma.$queryRaw<any[]>`select id, company, spec from erp_tally_outbox where status = 'approved' and company = any(${open}) order by created_at limit 5` : [];
  res.json({ ok: true, pollSeconds: 30, jobs });
});
tallyAgentRoutes.post("/outbox/:id/result", agentAuth, async (req, res) => {
  const b = req.body ?? {}, id = String(req.params.id);
  if (b.ok) await prisma.$executeRaw`update erp_tally_outbox set status = 'sent', tally_guid = ${String(b.guid ?? "")}, sent_at = now(), error = null where id = ${id} and status = 'approved'`;
  else await prisma.$executeRaw`update erp_tally_outbox set status = 'failed', error = ${String(b.error ?? "failed").slice(0, 500)} where id = ${id} and status = 'approved'`;
  res.json({ ok: true });
});

// The agent sends what it read, in chunks. "stamp" is one run's time; on the last chunk, anything of that kind (and date window)
// not seen in this run was deleted in Tally, so it is marked deleted here too.
tallyAgentRoutes.post("/records", agentAuth, async (req, res) => {
  const b = req.body ?? {};
  const company = String(b.company ?? "").slice(0, 200), kind = String(b.kind ?? "");
  const stamp = new Date(b.stamp);
  if (!company || !KINDS.includes(kind) || isNaN(+stamp) || !Array.isArray(b.rows)) return res.status(400).json({ error: "Bad batch." });
  const org = (await prisma.$queryRaw<{ organization_id: string }[]>`select organization_id from erp_tally_agent where id = ${(req as any).agentId}`)[0].organization_id;
  const rows = b.rows.filter((r: any) => r?.guid && r.hash && r.body).slice(0, 200);
  for (const r of rows) {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(r.date ?? "") ? r.date : null;
    await prisma.$executeRaw`insert into erp_tally_record (organization_id, company, kind, guid, name, voucher_date, hash, payload, first_seen, last_seen, changed_at)
      values (${org}, ${company}, ${kind}, ${String(r.guid)}, ${r.name ? String(r.name).slice(0, 300) : null}, ${date}::date, ${String(r.hash)}, ${String(r.body)}::jsonb, ${stamp}, ${stamp}, ${stamp})
      on conflict (organization_id, company, kind, guid) do update set name = excluded.name, voucher_date = excluded.voucher_date,
        changed_at = case when erp_tally_record.hash <> excluded.hash or erp_tally_record.deleted_at is not null then excluded.last_seen else erp_tally_record.changed_at end,
        hash = excluded.hash, payload = excluded.payload, last_seen = excluded.last_seen, deleted_at = null`;
  }
  let deleted = 0;
  if (b.final) {
    const f = /^\d{4}-\d{2}-\d{2}$/.test(b.from ?? "") ? b.from : null, t = /^\d{4}-\d{2}-\d{2}$/.test(b.to ?? "") ? b.to : null;
    deleted = f && t
      ? await prisma.$executeRaw`update erp_tally_record set deleted_at = ${stamp} where organization_id = ${org} and company = ${company} and kind = ${kind} and deleted_at is null and last_seen < ${stamp} and voucher_date between ${f}::date and ${t}::date`
      : await prisma.$executeRaw`update erp_tally_record set deleted_at = ${stamp} where organization_id = ${org} and company = ${company} and kind = ${kind} and deleted_at is null and last_seen < ${stamp}`;
  }
  res.json({ ok: true, received: rows.length, deleted });
});

import { Router, Request, Response } from "express";
import prisma from "../prisma/client";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, HrmsRequest } from "../middleware/rbac";
import { requireArea } from "../utils/areaAccess";
import { DEFAULT_ORG_ID as ORG } from "../config/defaultOrg";
import { validGstin, panOfGstin, stateOfGstin, renderNumber, fyLabel } from "../erp/rules";
import type { Q } from "../erp/erp.service";

/** Master data for the ERP (docs/erp F10 items, F11 parties, F02 numbering). One area grant: erp_master. */
export const erpMasterRoutes = Router();
erpMasterRoutes.use(authMiddleware, requireAuth, requireArea("erp_master"));

const q: Q = (sql, p = []) => prisma.$queryRawUnsafe(sql, ...p) as Promise<any[]>;
const bad = (res: Response, msg: string) => res.status(400).json({ error: msg });
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const page = (req: Request) => ({ limit: Math.min(+String(req.query.limit ?? 50) || 50, 200), offset: Math.max(+String(req.query.offset ?? 0) || 0, 0), term: `%${str(req.query.q, 80)}%` });
const dbError = (res: Response, e: any) => /duplicate key/.test(e?.message ?? "") ? res.status(409).json({ error: "That code (or GSTIN) is already in use." }) : /violates check constraint/.test(e?.message ?? "") ? bad(res, "A value is outside what is allowed.") : res.status(500).json({ error: "Could not save." });

// ── Units ──
erpMasterRoutes.get("/units", async (_req, res) => res.json(await q(`select id, code, name, dimension, to_base::float8 as to_base, decimals from erp_unit where organization_id=$1 order by dimension, to_base`, [ORG])));
erpMasterRoutes.post("/units", async (req, res) => {
  const { code, name, dimension } = { code: str(req.body.code, 12), name: str(req.body.name, 60), dimension: str(req.body.dimension, 20) };
  const toBase = Number(req.body.to_base);
  if (!code || !name || !dimension || !(toBase > 0)) return bad(res, "Give a code, name, dimension and a positive size.");
  try { res.status(201).json((await q(`insert into erp_unit(organization_id,code,name,dimension,to_base) values ($1,$2,$3,$4,$5) returning id`, [ORG, code, name, dimension, toBase]))[0]); } catch (e) { dbError(res, e); }
});

// ── Items ──
const KINDS = ["part", "material", "tool", "consumable", "service", "fixture"], REPL = ["buy", "make", "both"], TRACK = ["none", "lot", "serial"], COST = ["standard", "weighted_avg", "fifo"];
erpMasterRoutes.get("/items", async (req, res) => {
  const { limit, offset, term } = page(req);
  const rows = await q(`select id, code, name, kind, base_unit_id, replenishment, tracking, status, revision, hsn_sac, gst_rate_bp, standard_cost_paise::text, row_version from erp_item where organization_id=$1 and (code ilike $2 or name ilike $2) order by code limit $3 offset $4`, [ORG, term, limit, offset]);
  res.json(rows);
});
erpMasterRoutes.get("/items/:id", async (req, res) => { const [r] = await q(`select * from erp_item where organization_id=$1 and id=$2`, [ORG, req.params.id]); r ? res.json({ ...r, standard_cost_paise: String(r.standard_cost_paise) }) : res.status(404).json({ error: "Item not found." }); });
erpMasterRoutes.post("/items", async (req: HrmsRequest, res) => {
  const b = req.body ?? {};
  const code = str(b.code, 40).toUpperCase(), name = str(b.name, 200), kind = str(b.kind);
  if (!/^[A-Z0-9][A-Z0-9._/-]*$/.test(code)) return bad(res, "Item code may use letters, digits and . _ / - only.");
  if (!name) return bad(res, "Give the item a name.");
  if (!KINDS.includes(kind)) return bad(res, `Kind must be one of ${KINDS.join(", ")}.`);
  const repl = str(b.replenishment) || "buy", track = str(b.tracking) || "none", cost = str(b.costing_method) || "weighted_avg";
  if (!REPL.includes(repl) || !TRACK.includes(track) || !COST.includes(cost)) return bad(res, "Replenishment, tracking or costing method is not recognised.");
  if (kind === "service" && track !== "none") return bad(res, "A service cannot be lot or serial tracked.");
  const hsn = str(b.hsn_sac, 8) || null;
  if (hsn && !/^\d{4}(\d{2}(\d{2})?)?$/.test(hsn)) return bad(res, "HSN/SAC must be 4, 6 or 8 digits.");
  const rate = b.gst_rate_bp == null ? null : Number(b.gst_rate_bp);
  if (rate != null && (!Number.isInteger(rate) || rate < 0 || rate > 10000)) return bad(res, "GST rate must be in basis points (18% = 1800).");
  try {
    const r = await q(`insert into erp_item(organization_id,code,name,description,kind,base_unit_id,replenishment,tracking,costing_method,hsn_sac,gst_rate_bp,lead_time_days,scrap_bp,created_by)
      select $1,$2,$3,$4,$5,u.id,$6,$7,$8,$9,$10,$11,$12,$13 from erp_unit u where u.organization_id=$1 and u.id=$14 returning id`,
      [ORG, code, name, str(b.description, 1000) || null, kind, repl, track, cost, hsn, rate, Number(b.lead_time_days) || 0, Number(b.scrap_bp) || 0, req.user?.id ?? null, str(b.base_unit_id)]);
    if (!r.length) return bad(res, "Pick a base unit from the list.");
    res.status(201).json(r[0]);
  } catch (e) { dbError(res, e); }
});
// Edit with optimistic concurrency. Unit and tracking are fixed once an item leaves draft (docs F10 V1).
erpMasterRoutes.patch("/items/:id", async (req, res) => {
  const b = req.body ?? {}, version = Number(b.row_version);
  if (!Number.isInteger(version)) return bad(res, "Send the row_version you loaded.");
  const [cur] = await q(`select status from erp_item where organization_id=$1 and id=$2`, [ORG, req.params.id]);
  if (!cur) return res.status(404).json({ error: "Item not found." });
  if (cur.status !== "draft" && ("tracking" in b || "base_unit_id" in b)) return bad(res, "Unit and tracking cannot change after the item is active.");
  const STATUS = ["draft", "active", "obsolete"];
  if ("status" in b && !STATUS.includes(b.status)) return bad(res, "Status is not recognised.");
  try {
    const r = await q(`update erp_item set name=coalesce($3,name), description=coalesce($4,description), status=coalesce($5,status), hsn_sac=coalesce($6,hsn_sac), gst_rate_bp=coalesce($7,gst_rate_bp),
      tracking=coalesce($8,tracking), lead_time_days=coalesce($9,lead_time_days), row_version=row_version+1, updated_at=now()
      where organization_id=$1 and id=$2 and row_version=$10 returning row_version`,
      [ORG, req.params.id, str(b.name) || null, b.description ?? null, b.status ?? null, str(b.hsn_sac, 8) || null, b.gst_rate_bp ?? null, b.tracking ?? null, b.lead_time_days ?? null, version]);
    r.length ? res.json(r[0]) : res.status(409).json({ error: "Someone else changed this item. Reload and try again." });
  } catch (e) { dbError(res, e); }
});

// ── Parties ──
erpMasterRoutes.get("/parties", async (req, res) => {
  const { limit, offset, term } = page(req), side = str(req.query.side);
  const rows = await q(`select id, code, legal_name, trade_name, is_customer, is_supplier, gstin, pan, supplier_status, status, row_version from erp_party where organization_id=$1 and (legal_name ilike $2 or code ilike $2 or gstin ilike $2)
    and ($3 = '' or ($3='customer' and is_customer) or ($3='supplier' and is_supplier)) order by legal_name limit $4 offset $5`, [ORG, term, side, limit, offset]);
  res.json(rows);
});
erpMasterRoutes.post("/parties", async (req: HrmsRequest, res) => {
  const b = req.body ?? {};
  const code = str(b.code, 30).toUpperCase(), legal = str(b.legal_name, 200);
  if (!code || !legal) return bad(res, "Give a code and the legal name.");
  if (!b.is_customer && !b.is_supplier) return bad(res, "Mark the party as a customer, a supplier or both.");
  const gstin = str(b.gstin, 15).toUpperCase() || null, pan = str(b.pan, 10).toUpperCase() || null;
  if (gstin && !validGstin(gstin)) return bad(res, "That GSTIN does not pass the check. Please re-read it.");
  if (gstin && pan && panOfGstin(gstin) !== pan) return bad(res, "The PAN does not match the PAN inside the GSTIN.");
  try {
    const r = await q(`insert into erp_party(organization_id,code,legal_name,trade_name,is_customer,is_supplier,pan,gstin,tax_regime,credit_limit_paise,credit_days,created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
      [ORG, code, legal, str(b.trade_name) || null, !!b.is_customer, !!b.is_supplier, pan ?? (gstin ? panOfGstin(gstin) : null), gstin, str(b.tax_regime) || (gstin ? "registered" : "unregistered"), Number(b.credit_limit_paise) || 0, Number(b.credit_days) || 0, req.user?.id ?? null]);
    if (gstin) await q(`insert into erp_party_address(organization_id,party_id,kind,line1,state_code,is_default) values ($1,$2,'registered',$3,$4,true)`, [ORG, r[0].id, str(b.address_line1) || "(to be filled)", stateOfGstin(gstin)]);
    res.status(201).json(r[0]);
  } catch (e) { dbError(res, e); }
});
// A supplier starts pending; activating needs a different person than the creator (docs F11 V2).
erpMasterRoutes.post("/parties/:id/activate-supplier", async (req: HrmsRequest, res) => {
  const [p] = await q(`select created_by, is_supplier, supplier_status, pan from erp_party where organization_id=$1 and id=$2`, [ORG, req.params.id]);
  if (!p || !p.is_supplier) return res.status(404).json({ error: "Supplier not found." });
  if (p.created_by != null && p.created_by === req.user?.id) return res.status(403).json({ error: "Someone other than the person who added the supplier must activate it." });
  if (!p.pan) return bad(res, "Add the supplier's PAN before activating.");
  await q(`update erp_party set supplier_status='active', row_version=row_version+1, updated_at=now() where organization_id=$1 and id=$2`, [ORG, req.params.id]);
  res.json({ ok: true });
});

// ── Numbering ──
erpMasterRoutes.get("/numbering", async (_req, res) => res.json(await q(`select id, document_type, site_id, fy_label, pattern, next_value::text, gapless, max_length, active from erp_numbering_series where organization_id=$1 order by document_type, fy_label desc`, [ORG])));
erpMasterRoutes.post("/numbering", async (req, res) => {
  const b = req.body ?? {}, docType = str(b.document_type, 40), pattern = str(b.pattern, 80), fy = str(b.fy_label, 4) || fyLabel(new Date());
  if (!docType || !pattern.includes("{N")) return bad(res, "Give a document type and a pattern with a {N} counter.");
  try { renderNumber(pattern, { n: 1, fy, date: new Date(), site: "XXX" }); } catch (e) { return bad(res, (e as Error).message); }
  try { res.status(201).json((await q(`insert into erp_numbering_series(organization_id,document_type,site_id,fy_label,pattern,gapless,max_length) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [ORG, docType, str(b.site_id) || null, fy, pattern, !!b.gapless, Number(b.max_length) || 16]))[0]); }
  catch (e) { dbError(res, e); }
});

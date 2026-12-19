import { fyLabel, renderNumber, checkInvoiceNumber } from "./rules";

/** The one thing these services need from a database: run SQL inside the caller's transaction. */
export type Q = (sql: string, params?: unknown[]) => Promise<any[]>;

/**
 * F02. Allocates the next number from the active series. Call inside the same transaction as the document,
 * so a rollback hands the number back (gapless series). The row lock serialises concurrent callers.
 */
export async function allocateNumber(q: Q, a: { org: string; docType: string; siteId?: string | null; date: Date; docId?: string; siteCode?: string; fyStartMonth?: number }): Promise<string> {
  const fy = fyLabel(a.date, a.fyStartMonth ?? 4);
  const [s] = await q(
    `select * from erp_numbering_series where organization_id=$1 and document_type=$2 and coalesce(site_id,'')=coalesce($3,'') and fy_label=$4 and active for update`,
    [a.org, a.docType, a.siteId ?? null, fy]);
  if (!s) throw new Error(`No active numbering series for ${a.docType} in FY ${fy}. Create one in Settings > Numbering.`);
  const n = Number(s.next_value);
  const rendered = renderNumber(s.pattern, { n, fy, site: a.siteCode, date: a.date });
  const bad = checkInvoiceNumber(rendered, s.max_length);
  if (bad) throw new Error(bad);
  await q(`update erp_numbering_series set next_value=next_value+$2 where id=$1`, [s.id, s.step]);
  await q(`insert into erp_numbering_issued(series_id,value,rendered,document_id) values ($1,$2,$3,$4)`, [s.id, n, rendered, a.docId ?? null]);
  return rendered;
}

/** F02 V3: a cancelled gapless document keeps its number; mark it void so the gap report explains it. */
export async function voidNumber(q: Q, seriesId: string, value: number, reason: string) {
  if (!reason.trim()) throw new Error("A reason is required to void a number.");
  await q(`update erp_numbering_issued set voided=true, void_reason=$3 where series_id=$1 and value=$2`, [seriesId, value, reason]);
}

/** F02 gap report: values below next_value that were never issued. Empty for a healthy gapless series. */
export async function numberGaps(q: Q, seriesId: string): Promise<number[]> {
  const rows = await q(
    `select g as v from erp_numbering_series s, generate_series(1, s.next_value - s.step) g
     where s.id=$1 and (g - 1) % s.step = 0 and not exists (select 1 from erp_numbering_issued i where i.series_id=s.id and i.value=g)`, [seriesId]);
  return rows.map((r) => Number(r.v));
}

/** F05. Write an event in the caller's transaction. Replaying the same idempotency key is harmless. */
export async function emitEvent(q: Q, e: { org: string; name: string; producer: string; entity?: string; entityId?: string; payload?: object; key: string; version?: number }) {
  await q(
    `insert into erp_event_outbox(organization_id,name,schema_version,producer,entity,entity_id,payload,idempotency_key)
     values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (organization_id, idempotency_key) do nothing`,
    [e.org, e.name, e.version ?? 1, e.producer, e.entity ?? null, e.entityId ?? null, JSON.stringify(e.payload ?? {}), e.key]);
}

/** F05 worker side: claim a batch, publish, mark done; failures back off 1m, 5m, 30m, 2h, 12h then stop. */
const BACKOFF_MIN = [1, 5, 30, 120, 720];
export async function drainOutbox(q: Q, publish: (ev: any) => Promise<void>, limit = 50) {
  const rows = await q(`select * from erp_event_outbox where published_at is null and next_try_at <= now() and attempts < $2 order by occurred_at limit $1 for update skip locked`, [limit, BACKOFF_MIN.length + 1]);
  for (const ev of rows) {
    try { await publish(ev); await q(`update erp_event_outbox set published_at=now(), error=null where id=$1`, [ev.id]); }
    catch (err) {
      const wait = BACKOFF_MIN[Math.min(ev.attempts, BACKOFF_MIN.length - 1)];
      await q(`update erp_event_outbox set attempts=attempts+1, error=$2, next_try_at=now()+make_interval(mins => $3) where id=$1`, [ev.id, String((err as Error).message).slice(0, 500), wait]);
    }
  }
  return rows.length;
}

/** F07 integrity: returns the first sequence number whose link or hash is wrong, or null when the whole chain holds. */
export async function verifyAuditChain(q: Q, org: string): Promise<number | null> {
  const rows = await q(
    `select seq from (
       select seq, prev_hash, hash,
         lag(hash) over (order by seq) as expected_prev,
         encode(sha256(convert_to(prev_hash||'|'||organization_id||'|'||seq||'|'||coalesce(actor,'')||'|'||entity||'|'||coalesce(entity_id,'')||'|'||action||'|'||coalesce(changes::text,'')||'|'||coalesce(reason,''),'UTF8')),'hex') as recomputed
       from erp_audit_entry where organization_id=$1) t
     where hash <> recomputed or prev_hash <> coalesce(expected_prev,'') order by seq limit 1`, [org]);
  return rows.length ? Number(rows[0].seq) : null;
}

import type { Q } from "./erp.service";
import { allocateNumber, emitEvent } from "./erp.service";
import { issueValue } from "./rules";

export type JLine = { account: string; dr?: number; cr?: number; party?: string; narrative?: string; dims?: object };
type Base = { org: string; actor?: string };

/** F42. Posts one balanced journal. Same (source_type, source_id, version) returns the first journal instead of posting again. */
export async function postJournal(q: Q, a: Base & { date: string; sourceType: string; sourceId: string; version?: number; narrative?: string; lines: JLine[]; adjustment?: boolean; manual?: boolean; reverses?: string }): Promise<{ id: string; number: string; replay: boolean }> {
  const version = a.version ?? 1;
  const [dup] = await q(`select id, number from erp_journal where organization_id=$1 and source_type=$2 and source_id=$3 and source_version=$4`, [a.org, a.sourceType, a.sourceId, version]);
  if (dup) return { ...dup, replay: true };
  const dr = a.lines.reduce((s, l) => s + (l.dr ?? 0), 0), cr = a.lines.reduce((s, l) => s + (l.cr ?? 0), 0);
  if (!a.lines.length || dr !== cr || dr <= 0) throw new Error(`Journal does not balance: debits ${dr}, credits ${cr}.`);
  if (a.manual) { // F42 V3: sub-ledger control accounts move only through sub-ledger documents
    const ctl = await q(`select code from erp_account where organization_id=$1 and id = any($2) and (control_for is not null or not allow_manual_posting)`, [a.org, a.lines.map((l) => l.account)]);
    if (ctl.length) throw new Error(`Account ${ctl[0].code} cannot be posted to by hand.`);
  }
  const number = await allocateNumber(q, { org: a.org, docType: "journal", date: new Date(a.date + "T00:00:00Z"), docId: a.sourceId });
  const [j] = await q(
    `insert into erp_journal(organization_id,number,posting_date,source_type,source_id,source_version,adjustment,narrative,total_paise,posted_by,reverses_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
    [a.org, number, a.date, a.sourceType, a.sourceId, version, !!a.adjustment, a.narrative ?? null, dr, a.actor ?? null, a.reverses ?? null]);
  let n = 0;
  for (const l of a.lines) await q(`insert into erp_journal_line(journal_id,line_no,organization_id,account_id,dr_paise,cr_paise,party_id,narrative,dims) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [j.id, ++n, a.org, l.account, l.dr ?? 0, l.cr ?? 0, l.party ?? null, l.narrative ?? null, JSON.stringify(l.dims ?? {})]);
  await emitEvent(q, { org: a.org, name: "erp.journal.posted", producer: "erp.finance", entity: "journal", entityId: j.id, key: `journal:${a.sourceType}:${a.sourceId}:${version}`, payload: { number, total_paise: dr } });
  return { id: j.id, number, replay: false };
}

/** F42 reversal: mirror lines, original marked reversed. Not before the original's date; the period guard refuses closed periods. */
export async function reverseJournal(q: Q, a: Base & { journalId: string; date: string; reason: string }) {
  if (!a.reason.trim()) throw new Error("A reason is required to reverse a journal.");
  const [o] = await q(`select *, posting_date::text as pd from erp_journal where organization_id=$1 and id=$2 for update`, [a.org, a.journalId]);
  if (!o) throw new Error("Journal not found.");
  if (o.status === "reversed") throw new Error("This journal is already reversed.");
  if (a.date < o.pd) throw new Error("A reversal cannot be dated before the original.");
  const lines = await q(`select * from erp_journal_line where journal_id=$1 order by line_no`, [o.id]);
  const r = await postJournal(q, { ...a, date: a.date, sourceType: "reversal", sourceId: o.id, narrative: `Reversal of ${o.number}: ${a.reason}`, reverses: o.id,
    lines: lines.map((l) => ({ account: l.account_id, dr: Number(l.cr_paise) || undefined, cr: Number(l.dr_paise) || undefined, party: l.party_id ?? undefined, dims: l.dims })) });
  await q(`update erp_journal set status='reversed', reversed_by_id=$2 where id=$1`, [o.id, r.id]);
  return r;
}

/** Role -> account, from the org's defaults. Posting code asks for "inventory", never for an account code. */
export async function roleAccounts(q: Q, org: string, roles: string[]): Promise<Record<string, string>> {
  const rows = await q(`select role, account_id from erp_default_account where organization_id=$1 and role = any($2)`, [org, roles]);
  const m = Object.fromEntries(rows.map((r) => [r.role, r.account_id]));
  const miss = roles.filter((r) => !m[r]);
  if (miss.length) throw new Error(`Set default accounts for: ${miss.join(", ")}.`);
  return m;
}

/** F26 + F46. One stock movement, its ledger row, the balance cache and (for value in/out) its journal, in the caller's transaction.
 *  Receipts come in at `valuePaise`; issues leave at the current weighted-average share. */
export async function moveStock(q: Q, a: Base & { site: string; item: string; date: string; type: "receipt" | "opening" | "return_in" | "adjust_plus" | "issue" | "sale" | "return_out" | "adjust_minus" | "scrap" | "consumption"; qty: number; valuePaise?: number; sourceType: string; sourceId: string; version?: number; against?: string }) {
  if (!(a.qty > 0)) throw new Error("Give the quantity as a positive number; the movement type decides the direction.");
  const inward = ["receipt", "opening", "return_in", "adjust_plus"].includes(a.type);
  const [dup] = await q(`select id, value_paise from erp_stock_ledger where organization_id=$1 and source_type=$2 and source_id=$3 and source_version=$4 and item_id=$5 and site_id=$6`, [a.org, a.sourceType, a.sourceId, a.version ?? 1, a.item, a.site]);
  if (dup) return { id: Number(dup.id), value: Math.abs(Number(dup.value_paise)), replay: true };
  await q(`insert into erp_stock_balance(organization_id,item_id,site_id) values ($1,$2,$3) on conflict do nothing`, [a.org, a.item, a.site]);
  const [b] = await q(`select qty::float8 as qty, value_paise::float8 as value from erp_stock_balance where organization_id=$1 and item_id=$2 and site_id=$3 for update`, [a.org, a.item, a.site]);
  let value: number, review = false;
  if (inward) { value = a.valuePaise ?? 0; if (!Number.isInteger(value) || value < 0) throw new Error("Value must be whole paise."); }
  else {
    if (a.qty > b.qty) {
      const [s] = await q(`select allow_negative from erp_site where id=$1`, [a.site]);
      if (s?.allow_negative === "never") throw new Error(`Only ${b.qty} in stock; cannot issue ${a.qty}.`);
      review = s?.allow_negative === "review";
      value = b.qty > 0 ? issueValue(b.qty, b.value, b.qty) : 0; // negative stock: take what value exists, recost later (F46 V2)
    } else value = issueValue(b.qty, b.value, a.qty);
  }
  const sign = inward ? 1 : -1;
  const [row] = await q(
    `insert into erp_stock_ledger(organization_id,site_id,item_id,doc_date,entry_type,qty,value_paise,source_type,source_id,source_version,review,posted_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
    [a.org, a.site, a.item, a.date, a.type, sign * a.qty, sign * value, a.sourceType, a.sourceId, a.version ?? 1, review, a.actor ?? null]);
  await q(`update erp_stock_balance set qty=qty+$4, value_paise=value_paise+$5 where organization_id=$1 and item_id=$2 and site_id=$3`, [a.org, a.item, a.site, sign * a.qty, sign * value]);
  return { id: Number(row.id), value, replay: false };
}

/** F26 V7 / F42 F2: balance cache vs ledger, and stock value vs the inventory account. Both lists should be empty / zero. */
export async function stockChecks(q: Q, org: string, inventoryAccountId: string) {
  const drift = await q(`select b.item_id, b.site_id from erp_stock_balance b left join (select item_id, site_id, sum(qty) q, sum(value_paise) v from erp_stock_ledger where organization_id=$1 group by 1,2) l using (item_id, site_id) where b.organization_id=$1 and (b.qty <> coalesce(l.q,0) or b.value_paise <> coalesce(l.v,0))`, [org]);
  const [{ stock }] = await q(`select coalesce(sum(value_paise),0)::text as stock from erp_stock_ledger where organization_id=$1`, [org]);
  const [{ gl }] = await q(`select coalesce(sum(dr_paise-cr_paise),0)::text as gl from erp_journal_line where organization_id=$1 and account_id=$2`, [org, inventoryAccountId]);
  return { drift, stockPaise: Number(stock), glPaise: Number(gl), difference: Number(stock) - Number(gl) };
}

export async function trialBalance(q: Q, org: string) {
  const [t] = await q(`select coalesce(sum(dr_paise),0)::text as dr, coalesce(sum(cr_paise),0)::text as cr from erp_journal_line where organization_id=$1`, [org]);
  return { dr: Number(t.dr), cr: Number(t.cr) };
}

/** F47 V1/V4: open <-> locked <-> closed, one step at a time; closing needs every earlier period already closed. */
export async function setPeriodStatus(q: Q, a: Base & { periodId: string; to: "open" | "locked" | "closed" }) {
  const [p] = await q(`select * from erp_period where organization_id=$1 and id=$2 for update`, [a.org, a.periodId]);
  if (!p) throw new Error("Period not found.");
  const order = { open: 0, locked: 1, closed: 2 } as const;
  if (Math.abs(order[a.to as keyof typeof order] - order[p.status as keyof typeof order]) !== 1) throw new Error(`A period goes ${p.status} -> ${p.status === "open" ? "locked" : p.status === "locked" ? "open or closed" : "locked"}, one step at a time.`);
  if (a.to === "closed") {
    const earlier = await q(`select fy_label, month_no from erp_period where organization_id=$1 and start_date < $2::date and status <> 'closed' order by start_date limit 1`, [a.org, p.start_date]);
    if (earlier.length) throw new Error(`Close the earlier period first (FY ${earlier[0].fy_label}, month ${earlier[0].month_no}).`);
  }
  if (a.to === "open" && p.status === "closed") throw new Error("Reopen goes through locked.");
  if (p.status === "closed") { // reopening: only the newest closed period may reopen
    const later = await q(`select 1 from erp_period where organization_id=$1 and start_date > $2 and status = 'closed' limit 1`, [a.org, p.start_date]);
    if (later.length) throw new Error("Reopen the newest closed period first.");
  }
  await q(`update erp_period set status=$3, changed_by=$4, changed_at=now() where organization_id=$1 and id=$2`, [a.org, a.periodId, a.to, a.actor ?? null]);
}

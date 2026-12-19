# F47 — Period close and financial statements

Key: `erp.finance.close` · P1 · Depends on: F42–F46
Provenance: first-principles (month-end close discipline); Companies Act Schedule III formats; Carbon docs (behaviour: Open → Locked → Closed lifecycle one direction unless reopened; close must go oldest first and reopen newest first; seeded checklist of auto/action tasks with blocker vs warning severity; auto checks fail closed; snapshots cumulative; Balance Sheet Net Income computed row; reports by posting date; account drill-down).

## 1. Purpose and 5 whys
Make "the month is done" a verifiable fact. Why lock before close? Operations stop posting while accountants still adjust. Why a checklist of automatic checks? Humans forget; unposted GRNs distort books. Why snapshots? Fast reports and proof of what was signed.

## 2. Model
- `erp_period` (F42) with `lock_at/by`, `close_at/by`.
- `erp_close_task_def` (org, key, name, kind auto|action|manual, severity blocker|warning, required, active, system bool, evaluator key) / `erp_close_task` (period_id, def_id, status open|done|skipped, skip_reason, done_by/at, notes, last_evaluated_at, detail jsonb).
- `erp_balance_snapshot` (period_id, account_id, dims hash?, closing_balance, dr_total, cr_total) cumulative through period end.
- `erp_report_definition` (balance_sheet, pnl, trial_balance, cash_flow, schedule views) formats.
- `erp_year_end` (fy, closing journal ids, retained earnings transfer).

## 3. Seeded checklist (auto evaluators; fail closed if evaluator missing)
Blockers: unposted operational documents dated in period (GRN, dispatch, invoices, payments, notes, count sheets, stock adjustments); draft journals dated in period; trial balance debits ≠ credits; sub-ledger vs control tie-outs (AR, AP, stock, fixed assets) mismatch; **negative stock** unresolved review items; external book sync (Tally bridge) not complete if enabled; bank reconciliation not done for bank accounts flagged mandatory; GST: unmatched IRN/e-way failures older than N days; payroll journal from HRMS missing for the month when linked.
Warnings (skippable with reason): depreciation run posted; revenue recognition run; lease runs; recurring journals executed; invoices pending for dispatches posted in the period; intercompany unmatched; TDS deducted vs deposited; open count sheets; open WOs completed but not closed; GRIR ageing > 90 days.
Action tasks: "Lock the period", "Review negative stock", "Review financial statements", "Management sign-off".

## 4. Rules
- V1 transitions: open → locked → closed; reopen closed → open (newest closed first) clears later snapshots; unlock locked → open.
- V2 locked: operational posting refused; accounting-adjustment journals allowed with intent flag and approval; closed: nothing posts (DB trigger backstop).
- V3 close re-evaluates the whole checklist **server-side**; refuses unless all required tasks done/skipped and no blocker fails; error names the blocking task.
- V4 can't close if any earlier period isn't closed; one close/reopen at a time per entity (advisory lock).
- V5 skip needs non-empty reason; blockers cannot be skipped; auto tasks cannot be marked done manually.
- V6 year-end: close P&L accounts to retained earnings (journal pair, reversible via reopen), carry forward balances.
- V7 reports use posting date, not period assignment, so ranges span open and closed periods; Balance Sheet always includes computed Net Income row inside equity.
- V8 reports **support dimension filters** (improvement over reference).

## 5. Statements and reports
Trial balance (opening, debits, credits, closing, by entity or consolidated), Balance Sheet and P&L in Schedule III layout (with comparative year), Cash Flow (indirect, mapped by account flags), ledger/day book/cash book, receivable/payable ageing (by due date and by invoice date), GST reconciliation to books, stock valuation with tie-out, project/cost-centre P&L, bank-ready stock statement and debtors statement, management dashboard: working capital, DSO/DPO/DIO, OTIF, gross margin by customer/item.
All numbers drill down to journals then to source documents; export XLSX/PDF; schedule monthly pack by email.

## 6. UI
Close page: progress bar, task list grouped (blockers red), each task links to the screen that fixes it; "Lock", "Close" buttons enabled by rules; period timeline with status chips.

## 7. Tests
Gate matrix; fail-closed evaluator; ordering rules; reopen clears snapshots; balance sheet balances after year-end; dimension-filter reconciles to total.

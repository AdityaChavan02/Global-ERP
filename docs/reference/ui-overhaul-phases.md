# UI overhaul - phased plan (2026-09-07)

User request batch: layout container, table unification, tasks polish,
chart theming, PMG cards/drill-in/notifications, employee master, internal
dashboard theme. Each phase = one PR merged straight to `main`.

Decisions: D1 keep recharts + fix theming; D2 white container universal
in AppShell, full-bleed pages fill it, 3px gap; D3 single-select inline
assignee (multi in drawer); D4 drop manual PMG org code, show auto ID;
D5 employee master = resizable drawer, keep full page by URL.

| Phase | Items | Status |
|---|---|---|
| 1 Shell foundation | 1.1 white container `#fdfdfd`+inner card, 3px gap · 1.2 soften `--table-header` · 1.3 notif panel large again + Inbox unclip | **DONE PR #44** |
| 2 Table primitive (DONE #45) | 2.1 unify table.tsx/DataTable header+border+row · 2.2 cell-level edit highlight + click any editable col · 2.3 `combobox` editable type (search box) | TODO |
| 3 Task list rebuild (DONE #46) | 3.1 retheme taskMeta.ts onto tokens · 3.2 TaskListView -> DataTable, every cell editable + bounded name width · 3.3 configurable group-by (T1) + checklist fields in expanded rows (T2) | TODO |
| 4 Task board + drawer (DONE #47) | 4.1 board column tints for TO DO/PLANNING/IN PROGRESS · 4.2 status circles: drop grey fill, centre icon · 4.3 TaskDrawer transparent name+checklist inputs + redesigned comment composer | TODO |
| 5 Tasks page + calendar (DONE #48) | 5.1 remove "Add task" btn, move Search/Filter under view tabs · 5.2 comprehensive task filters · 5.3 calendar unscheduled 3-dot menu (reminder/assign/due/open) | TODO |
| 6 Charts (DONE #49) | 6.1 shared chart theme in ui/chart.tsx · 6.2 fix invisible text HR+Finance+MyWork · 6.3 fix invisible text dept dashboards+rest | TODO |
| 7 PMG project cards (DONE #50) | 7.1 PmgProjectsView 2 cards/row + smaller badges/text · 7.2 per-dept progress bar colours · 7.3 New Project dialog: drop org code, show auto ID, scope checkboxes | TODO |
| 8 PMG notif + drill-in (DONE #51) | 8.1 PMG notification fan-out (drawing overdue/blocker/deliverable/project created) · 8.2 Project Overview metric tiles -> related-record sidebar · 8.3 Needs-PMG-attention + Activity rows -> sidebar | TODO |
| 9 PMG scrum + tables | 9.1 Weekly Scrum -> tasks TaskBoardView, remove reminder fn · 9.2 Billing & Collection table -> shared Table · 9.3 Vendor Master Data table -> shared Table | TODO |
| 10 Employee master | 10.1 EmployeeMasterList -> theme + DataTable · 10.2 EmployeeProfile -> resizable right drawer (keep full page by URL) · 10.3 field->dropdown conversions (dept/designation/manager/status) | TODO |
| 11 Internal dashboards A | 11.1 dept dashboards (Mech/Elec/Plumb/Struct/Arch) · 11.2 DeliveryHead+HR+MyDashboard · 11.3 AdminDashboard | TODO |
| 12 Internal dashboards B | 12.1 ExportDashboard · 12.2 VendorManagementDashboard · 12.3 chat.tsx internal surfaces | TODO |
| 13 Approvals + reminders backlog (DONE #58) | 13.1 `reimbursement_pending` quick decider · 13.2 reminder bell on Leave "Approvals Awaiting You" rows · 13.3 PMG project create/scope audit logging | TODO |
| 14 Design department (DONE #59) | 14.1 C14 QA-QC Inspections log (real `/pmg/design/inspections` CRUD + Structural tab) · 14.2 C15 Materials pipeline (`/pmg/design/materials` CRUD + Structural tab) · 14.3 C16 strip demoProjects/Drawings/Inspections/Materials from StructuralDashboard, KPIs off real data | TODO |
| 15 Remaining backlog (DONE #60) | 15.1 F10 birthday/anniversary daily notification job (`celebrations.job.ts`) · 15.2 chat composer redesign (token send button, `rounded-card` field, real focus ring) — T3 copilot-checklist deferred, no copilot task surface to hang it on · 15.3 drop Vendor Master Data war-room tab + `?tab=` URL sync + PMG project quick-search; sidebar sub-items deferred (needs NavItem children + LeftSidebar support) | TODO |

All 15 phases merged (PRs #44-60).

**Post-batch regression audit (2026-09-07):** Phase 2's global `table thead th`
rule was still white-ing out `<thead className="bg-primary...">` headers on the
export / freight forms (ExportDashboard x3, Air/Ocean freight, Packing RFQ,
Vendor Registration) - fixed with `[&_th]:` overrides in PR #63. Everything else
(shell container, combobox, chart legend, PMG scrum rewrite, PmgProjectOverview
drill-in, EmployeeProfileDrawer) reviewed clean. TasksPage stray `const` between
imports moved (PR #63).

Deferred / not scheduled: Finance Invoice OCR (provider+budget), calendar INSERT
500 on prod (needs `diag_calendar.sql` run), delete `theme.css` `!important` dark
block, T3 copilot checklist visibility (needs a copilot task-render surface
first), PMG sidebar sub-items (needs `NavItem.children` + LeftSidebar nesting),
Architecture C6 BIM/spec demo data (`demoBimModels`/`demoSpecs` in
ArchitectureDashboard).

## Key file map
- Shell: `shell/AppShell.tsx`, `shell/PageContainer.tsx`, `shell/TopNavbar.tsx`, `shell/LeftSidebar.tsx`, `shell/NotificationBell.tsx`, `InboxPage.tsx`
- Tables: `ui/table.tsx`, `ui/data-table.tsx`, `ui/combobox.tsx`, `ui/row-actions.tsx`
- Tasks: `tasks/TasksPage.tsx`, `tasks/TaskListView.tsx`, `tasks/TaskBoardView.tsx`, `tasks/TaskCalendarView.tsx`, `tasks/TaskDrawer.tsx`, `tasks/taskMeta.ts`
- Charts: `ui/chart.tsx` + 13 dashboards; lib = recharts
- PMG: `pmg/PmgProjectsView.tsx`, `PMGDashboard.tsx`, `pmg/usePmgData.ts`, backend `rag_backend/src/routes/pmg.routes.ts` (project create already auto-generates id + accepts `scope`)
- Employee master: `hrms/EmployeeMasterList.tsx`, `EmployeeProfile.tsx`
- Tokens: `styles/theme.css`, `styles/aesthetic.css` (`table thead th` default at aesthetic.css:245)

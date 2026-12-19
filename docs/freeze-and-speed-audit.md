# ClusterHR: why it freezes, hangs and runs slow

Date: 11 December 2026. Nothing in the product was changed or published for this audit.

## The short answer

There is no single bug. Five habits cause almost all of it, and they feed each other.

1. **Screens throw away and rebuild what is already on them.** Parts of a page are re-created on every redraw instead of only getting new data. Result: typing loses focus, dialogs close, forms reset, and each rebuilt row asks the server for the same thing again.
2. **The server does a whole job one record at a time while you wait.** Opening payroll, reconciling attendance, importing people and mailing payslips each make hundreds to thousands of database calls in one request.
3. **The server can only talk to the database 5 times at once.** One heavy job fills the queue and unrelated screens wait. When the wait times out during the sign-in check, you are treated as signed out.
4. **Heavy work runs on the screen's only thread.** Making PDFs and reading bill photos lock the page until finished. This is the "page isn't responding" message.
5. **The app keeps asking the server the same things.** Several timers run in every open tab, some once for every menu button.

## What was checked, and what was not

| Done | Detail |
|---|---|
| Every source file read | 12 readers covered the screen and server code (about 159,000 lines). Exceptions: two files that are only embedded image data. |
| Live server logs | 72,619 requests, 8 to 11 December. |
| Serious findings | The main ones were checked again in the code. Others rest on the reader's report. |
| Every page in a browser | On a private copy on this PC. See "Browser run". |

Not done: nothing was clicked on the live site, no phone hardware was tested, and savings, imports and mails were not run end to end. Findings from reading code are not proof that a user has hit them.

## Measured on the live system

| Measure | Value |
|---|---|
| Typical request | 0.05 s |
| 9 in 10 finish within | 0.21 s |
| 1 in 100 takes more than | 1.57 s |
| Longer than 10 s | 212 requests |
| Longest | 300 s, cut off (2 requests) |
| "No free database connection" errors | 191, all on 8 and 9 December |
| Requests that are only background checking | 69% |
| Cold starts in 7 days | 61 |
| Opening the payroll period | typical 4.8 s, 1 in 20 over 10.9 s |
| Chat "anything new?" checks | 18,025 in 3.5 days |

So the server is usually fast. The pain is in a small number of very heavy actions, and in the screens themselves.

## All causes, counted

478 findings. 121 of them are in modules that are switched off on the live site (vendors, procurement, finance, project management, tasks, AI chat). Every one is listed in [freeze-audit-findings.md](freeze-audit-findings.md).

| Kind of cause | High | Medium | Low | All |
|---|---|---|---|---|
| Shows wrong, stale, made-up or lost data | 12 | 48 | 32 | 92 |
| Spinner with no end / error not shown | 2 | 23 | 57 | 82 |
| Double submit / pressed twice | 6 | 34 | 29 | 69 |
| Other waste or defect | 1 | 23 | 35 | 59 |
| Server does too much inside one request | 6 | 12 | 15 | 33 |
| Polling and repeated requests | 1 | 14 | 16 | 31 |
| Screen redraws or remounts itself | 5 | 6 | 18 | 29 |
| Database connections exhausted or held | 2 | 15 | 10 | 27 |
| Loads more than needed (no paging or limit) | 0 | 10 | 17 | 27 |
| Work after the reply / timers that stall | 0 | 9 | 5 | 14 |
| Heavy work freezes the screen | 1 | 4 | 5 | 10 |
| Leaks: not cancelled or cleaned up | 0 | 1 | 4 | 5 |

| How often it happens | High | Medium | Low | All |
|---|---|---|---|---|
| On a user action | 18 | 124 | 116 | 258 |
| Every page visit | 9 | 28 | 41 | 78 |
| Rare | 0 | 21 | 48 | 69 |
| Every redraw or keystroke | 7 | 11 | 17 | 35 |
| Only as data grows | 0 | 10 | 16 | 26 |
| Every poll / timer | 2 | 5 | 5 | 12 |

The grouping into kinds is done by keyword, so treat the split as close, not exact. The total is exact.

## The serious ones on the live product

### Page freezes or resets

| Screen | What happens | How often |
|---|---|---|
| Policy settings | A text box loses focus after each letter typed (checked in code) | Every keystroke |
| Leave approvals | The table is rebuilt on every redraw; each row asks for its reminders again; an open reminder box closes | Every redraw |
| Any table with a reminder button | One server request per row | Every visit |
| Uniform, shoes and ID cards | Any save by anyone rebuilds the tab within 30 s: typed text, taken photo and open camera are lost (checked) | While the page is open |
| Onboarding form (HR and candidate) | Switching window or a background refresh wipes what was typed (checked) | Often |
| Payslips, several months as a ZIP | Page locks until every PDF is drawn; no cancel | Each bulk download |
| Asset invoice photo reading | Page locks while the text is read | Each photo |
| Offer letter, Send Email | Pages are rebuilt while being captured, so sending is likely to fail every time (not clicked) | Each send |
| Phone punch | No time limit: weak signal can leave "Sending..." for ever (checked) | Weak network |

### Server work that takes seconds to minutes

| Action | Why |
|---|---|
| Opening payroll | Recalculates overtime for each person and day, and writes it, just to show the page |
| Attendance reconcile or reassign a punch | Re-works every punch ever stored, one day at a time |
| Employee import | Up to 2,000 rows one by one, then a full reconcile |
| Mail payslips | One after another inside one request; a second click mails people twice |
| Saving an employee with shift fields | Re-works all their past days after replying, where this hosting slows the processor to almost nothing |
| Phone punch pages and approval queues | Look up users one at a time (about 60 to 120 database calls) |

### Pay and records that can be wrong

These are not speed problems, but they matter more. Please treat them first.

| Where | Problem |
|---|---|
| Payslips, multi-month ZIP | Other months use the selected month's worked days, leave, overtime and advances |
| Payslips, first load | The suggested worked days for people who left are never applied, so they can show a full month (checked) |
| Payslips, department filter | Departments outside payroll scope can stay in the list and ZIP (checked) |
| Employee edit panel, Documents screen | The previous person's data or files can show under the new name, and can be saved or deleted there |
| Onboarding PDFs | If the employee number is not found, the first search hit is used |

## Wasted requests

- The chat unread check runs once **per menu button**, every 10 seconds, in every open tab (checked). It should run once.
- Several 4 to 30 second timers keep running when the tab is hidden, and can overlap when the server is slow.
- A stalled read is retried 4 times at 45 s each: about 3 minutes of spinner, and 4 times the load.
- Many lists are re-fetched whole after changing one row.

## Beside speed: security

- Two print windows (export inquiry response and export comparison report) put typed text into the page without escaping it. A vendor could run code in a staff member's browser. Both belong to switched-off modules, so the risk on the live site is low. Fix before switching them on.
- `chat.tsx` contains a hand-typed table of staff identity and bank details. A search of the built website files did not find it, but it should be removed from the source.
- The AI database import runs model-written SQL directly. Keep `NON_HR_MODULES` off until fixed.

## Fix order

All of these are code changes. None needs a bigger or always-on server.

| Step | What | Effect |
|---|---|---|
| 1 | Fix the five pay and record problems above | Correct money and records |
| 2 | Stop screens rebuilding themselves (policy, leave, ID cards, onboarding, offer letter) | Ends lost typing and closing dialogs |
| 3 | One chat check per tab, pause timers in hidden tabs, one reminder request per table | Large share of the 69% background traffic gone |
| 4 | Show the payroll page from saved numbers; recalculate only on a button or when attendance changes | About 5 to 11 s down to about 1 s (estimate) |
| 5 | A database error must never sign you out; give every slow action a time limit and a busy button | No false sign-outs or double sends |
| 6 | Move PDF and photo reading off the screen's thread | No "page isn't responding" |
| 7 | Reconcile, import and mail in small batches with progress | No 5-minute requests |

Steps 1 to 3 are small. Step 7 is the largest.

## Browser run

All 118 page addresses were opened on a private copy of the app with a copy of the live data, signed in as an admin, with outside services off. On each page the first text box was typed in and tabs and column headings were pressed. Desktop size:

| Measure | Result |
|---|---|
| Pages that hung | 0 |
| Pages still redrawing when left alone | 0 |
| Script errors | 0 |
| Longest single stall | 0.28 s (Phone Punch), on this PC at full speed |
| Redraws while loading | about 100 on the dashboard, menu, punch places, phone punch, compliance and finance pages; 10 to 40 on most others |
| Requests per page load | 23 to 43 |
| Of which chat unread checks | 15 on almost every page (10 "anything new?" and 5 "how many"), where 3 would do |
| "Who am I / what may I open" | asked 3 to 4 times per page load |

So no page loops or locks just by being opened with today's data. The freezes come from **actions** (bulk PDFs, photo reading, large results), and the "it reset on me" complaints from screens rebuilding themselves.

Other things the run showed:
- Switched-off modules still have working page addresses on the screen side. They call the server, get "not found", and some then show made-up sample figures.
- Clearing a month or date box sends a request with an empty value (my attendance, late stay).

### Phone size, processor slowed 4 times

Again 118 pages, none hung, and all settled once loaded. But stalls where a tap is ignored are clearly visible:

| Page | Longest single stall | Total time blocked while loading and using |
|---|---|---|
| Biometric attendance | 0.86 s | 5.5 s |
| Leave | | 3.6 s |
| Punch places | 1.08 s | 2.9 s |
| Advances | 1.38 s | 2.6 s |
| Payroll | 1.14 s | 2.2 s |
| Recruitment | | 2.0 s |

Anything over about 0.2 s feels sticky. These six are the first to make lighter on phones. A slowed PC is only a stand-in for a real phone.

The test copy cannot read encrypted values (identity and bank numbers, stored chat files), so those were blank; the chat message list failed for that reason only.

## Fixes made on 11 December 2026 (not published yet)

Code as it was before these changes: `backups/before-hang-fixes-20261211`.

| Fix | Checked how |
|---|---|
| Tables no longer rebuild every cell on each redraw (policy, leave and all shared tables) | Policy settings box keeps focus in the browser |
| One chat unread check per tab instead of one per menu button | Browser: pages load with 8 to 18 fewer requests |
| One reminder request per page instead of one per row | Build only |
| ID cards and uniform screen reloads data without rebuilding the tab | Page opens; refresh not triggered |
| Onboarding form is no longer wiped by a background refresh | Build only |
| Offer letter pages stay in place while being sent | Page opens; Send not clicked |
| Channel and notification timers pause in hidden tabs and do not overlap | Build only |
| A stalled load is retried once, not three times; a phone punch gives up after 60 s with a clear message | Build only |
| Payroll month change shows loading; a late older month is ignored | Page opens |
| A busy database gives "try again", not a sign-out | Typecheck only |
| The same slow page requested twice is built once | Typecheck only |
| The people-with-access lookup is reused for 10 s | Typecheck only |
| Saving an employee re-works past attendance only when shift or overtime settings really changed | Typecheck only |

Typecheck and build are clean; 78 tests pass (the tests that need a database were not run).

### Still able to stall

- A several-month payslip ZIP (also calculates the other months wrongly).
- Reading a bill photo.
- Opening payroll still recalculates overtime first (about 5 s).
- Attendance reconcile, employee import and mailing payslips still run as one long request.

## Unused code removed (11 December 2026, not published)

63 files that nothing could open (about 10,500 lines), and the libraries only they or nobody used. Backup: `backups/before-dead-code-removal-20261211`. Typecheck, build and 78 tests pass. Audit findings that point at removed files no longer apply.

## Found while checking: the two salary calculators disagree on PF

`Frontend/src/app/utils/payslipCalculator.ts` takes PF on the basic actually earned (after loss of pay). `rag_backend/src/utils/payroll/payslipCalculator.ts` takes it on the full basic. They differ for anyone with loss of pay whose PF depends on basic. Not changed: the owner must say which rule is right.

**Settled 11 December 2026:** the owner chose full basic. The screen copy now matches the server (parity script passes, test `tests/hrms/pfFullBasic.test.ts`). Not published.

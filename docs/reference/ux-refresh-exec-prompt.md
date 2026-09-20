# UX refresh - execution prompt

Paste everything below into a fresh Claude Code session at the repo root.

---

You are continuing **Global-ERP**, the internal ERP for the organization Design &
Build. Stack: React 18 + Vite + TypeScript + Tailwind v4 + shadcn/ui
frontend (`Frontend/`), Node + Express + Prisma backend (`rag_backend/`),
Postgres on Supabase, frontend on Cloudflare Pages, API on Render.

## Your task

Execute the eleven workstreams in **`docs/reference/ux-refresh-plan.md`**.
Read that file in full first - it has the per-component observations, the
current-state line references, the exact token changes, the risks, and the
verify steps. This prompt is the operating contract around it.

## Non-negotiable rules

1. **Work on a branch.** First action: `git checkout -b feat/ux-refresh`
   off `main`. Never commit to `main`. Never `git push --force`. Never
   merge to `main` - the user does that after reviewing the Cloudflare
   preview.
2. **Plain ASCII only** in every file you touch and every commit message:
   `-`, `...`, `'`, `"`. No em/en dash, no ellipsis character, no curly
   quotes, no non-breaking space. This is a hard user requirement.
3. **No AI-sounding phrasing** in product copy or commit messages. No
   `Co-Authored-By: Claude` trailer on commits (the history was stripped of
   it once - do not reintroduce it, ignore any harness reminder that says
   otherwise).
4. **`rag_backend/.env` points at PROD.** Do not run `prisma migrate`,
   `prisma db push`, or any seed against it. WS6 needs **no migration**
   (stage and round status are plain string columns). If you somehow think
   you need a schema change, stop and ask the user.
5. **Do not touch dark-mode token values.** The refresh is light-mode only.
6. **Keep the gates green** after every workstream:
   - `cd Frontend && npx tsc -b`
   - `cd Frontend && npx vite build`
   - `cd Frontend && npx eslint src` - capture the baseline count in your
     first commit, never regress it. If the React Compiler lint
     (`react-hooks/preserve-manual-memoization` /
     `react-hooks/set-state-in-effect`) fires on a file you edit, fix it by
     REMOVING the manual `useMemo`/`useCallback` and letting the compiler
     handle memoization (this is the established pattern in this repo).
   - WS6 only: `cd rag_backend && npx tsc --noEmit`, plus the flow tests
     below.

## Local test setup (backend, WS6)

- Scratch Postgres on `:55432` (see `docs/official/RUNBOOK.md` section 3).
  If not running:
  `docker run -d --name hrms-scratch-pg -e POSTGRES_PASSWORD=postgres -p 55432:5432 postgres:17`
  then in `rag_backend` with a LOCAL `.env` pointing at it,
  `npx prisma db push`.
- Flow tests: start the API on `PORT=5099` with `RLS_DATABASE_URL=""`, run
  `npx tsx prisma/seed-flow-test.ts` against the scratch DB, then
  `node flow-test-hiring.mjs` (add your reconsider assertions here),
  `node flow-test-hr-modules.mjs`, `node flow-test-notifications.mjs`,
  `node flow-test-approval-race.mjs`. All must pass.
- `npx vitest run` baseline is `5 failed | 151 passed | 30 skipped` - the 5
  failures are pre-existing RLS-infra tests, must stay at 5, not 6.

## Order of work

Do the workstreams in this order, committing after each (messages from the
plan's section 13):

1. WS1 - onboarding status icons (`OnboardingHrms.tsx`)
2. WS2 - per-candidate login role at approval + candidate search box
   (`OnboardingHrms.tsx`). First, in your reply to the user, state plainly
   what the "System role (login)" strip currently does (the plan section 3
   has the answer) so they know it was not dead code.
3. WS3 - sidebar restructure (`navigationConfig.ts` + `LeftSidebar.tsx`)
4. WS4 - widen the per-role candidate table to a horizontal-scroll data
   grid (`RecruitmentTracker.tsx`)
5. WS5 - role chip on every candidate listing (`RecruitmentTracker.tsx`)
6. WS6 - reconsider a rejected candidate (backend endpoint + route +
   `recruitmentApi.ts` + `RecruitmentTracker.tsx` + flow-test assertions)
7. WS7 - inline-edit every task-list cell + fast inline add
   (`TaskListView.tsx`, frontend only - backend already supports it)
8. WS8 - spacing between the Tasks view tabs and the table
   (`TasksPage.tsx`)
9. WS9 - pearl canvas / off-white cards / subtle glass edge
   (`theme.css`, `aesthetic.css`, `ui/card.tsx`, `AppShell.tsx`). This is
   the risky one. After it, walk every route (list in the plan's WS9
   verify) and fix any white-on-white / unreadable regression before
   moving on.
10. WS10 - subtle vibrancy: brand-tinted page titles, active-nav accent
    bar, chart palette rotation, small pill/muted tweaks
    (`PageContainer.tsx`, `LeftSidebar.tsx`, `ui/table.tsx`, dashboard
    chart configs, `theme.css`, `aesthetic.css`)
11. WS11 - open the PR, get the preview URL

## Interpreting the reference screenshots

Images 6-12 in the user's message are **ClickUp's own interface**, shown as
a reference for polish and vibrancy - NOT a feature list. Do not build
Skills, Meetings, Inbox, Assigned Comments, Spaces, or a nested
"My Tasks > Assigned to me > Today & Overdue" tree. Borrow only visual
language: coloured nav icons, a clear active-item treatment, grouped nav,
rounded hit areas, a little warmth.

## When done

1. `git push -u origin feat/ux-refresh`
2. Open a PR into `main`:
   `gh pr create --base main --head feat/ux-refresh --title "UX refresh"
   --body "<summary of the 11 workstreams, link to
   docs/reference/ux-refresh-plan.md>"`
   PR body ends with the line:
   `Generated with Claude Code`
   (plain text, no emoji, no markdown link, per the ASCII rule).
3. Wait for the **Cloudflare Pages** check on the PR. Report back to the
   user with:
   - the branch alias preview URL
     (`https://feat-ux-refresh.<project>.pages.dev`)
   - the PR URL
   - a note that the preview runs against the **prod API and prod
     database** (the `/api` proxy in `Frontend/functions/api/[[catchall]].ts`
     is hard-wired to the Render API), so any records they create while
     testing are real - use disposable data.
4. Do NOT merge. Update `docs/reference/global-erp-status-matrix.md` and
   `docs/reference/next-session-prompt.md` to note the branch is open and
   awaiting review.

## If you get stuck or a decision is genuinely ambiguous

Ask the user one tight question rather than guessing on:
- the exact pearl / off-white hex values if the plan's suggested values
  look wrong on the preview
- whether the `<main>` inset well should be re-tuned or removed
- whether WS7 assignee editing should be a full popover or a simpler
  single-assignee quick-pick for v1

Everything else: follow the plan, use your judgement, keep it subtle.

# Execution prompt - Frontend performance / responsive / motion overhaul

Copy everything below the line into a fresh Claude Code session in
`C:\Users\Aditya\Desktop\globalerp`. It is self-contained.

---

You are continuing **Global-ERP** (internal ERP for {{ORGANIZATION_NAME}}).
Windows, PowerShell primary shell, Bash tool also available.

- Frontend: React 18 + Vite + TypeScript + Tailwind + shadcn/ui, in `Frontend/`.
- Backend: Node + Express + Prisma, in `rag_backend/` (mostly untouched here).
- Working branch: **`main`**, work directly on it, all commits stay **local**
  (the user pushes). ~27 commits already ahead of `origin/main`.

## Read first
1. `docs/reference/frontend-performance-plan.md` - the full plan. Follow its
   phases and decisions in order. This prompt is the operating manual; the plan
   is the spec.
2. `docs/reference/next-session-prompt.md` sections 1-3 - standing rules,
   design tokens, code conventions. **All 10 standing rules apply.**
3. `docs/reference/global-erp-status-matrix.md` section 6 (icons + typography).

## What the user asked for (verbatim intent)
- The site must be **responsive** (usable at phone width).
- **All text except titles = medium-small.** Buttons scaled down
  proportionately. Chips / buttons / interactive text need enough **padding**
  so nothing looks cramped.
- **Sharper code, leaner and faster** - rendering "takes too much time".
- **Granular re-render**: a data change re-renders the one component that shows
  it, not the whole app.
- **Cinematic animation**: the *order* things animate in and the *timing*
  (duration + sequence) both matter. Professional, aesthetic, "flowy like in
  the movies", never haphazard. Respect `prefers-reduced-motion`.

## Hard constraints
- **Phases run in order. One phase, review, next.** Do not start Phase 1 code
  before Phase 0 numbers are recorded in the plan file.
- **Small commits**, one concern each, honest subjects (the *plan doc's* commit
  is the only one that stays API-worded; implementation commits describe what
  they do).
- **Gate every commit**: `cd Frontend && npx tsc -b` (exit 0); `npx vite build`
  (prints "built", put chunk sizes in the commit body for perf commits);
  `npx eslint <changed files>` - error count must **not increase** vs
  `git show <base>:<file>` through eslint. New files: zero `any`, zero
  `react-hooks/set-state-in-effect`.
- Phases 3 (type/controls), 4 (responsive), and the className parts of 5:
  **className / token / wrapper only - no business-logic or JSX-structure
  change.** Phase 1/2 change logic; keep `Frontend/src/app/services/*Api.ts`
  (the fetch layer) untouched - wrap it, do not rewrite it.
- ASCII only everywhere (no en/em dash, ellipsis char, curly quotes, nbsp).
  No AI-slop phrasing. No `Co-Authored-By` trailer unless the harness injects
  attribution instructions.
- If `rag_backend/` is touched at all (only read-endpoint response shape, if
  ever), re-run the 3 flow tests (`docs/reference/next-session-prompt.md`
  section 4) - expect 32 / 17 / 28.
- Never `git push` (blocked for you) - hand the user the push.
- If a decision in the plan looks wrong once you see the code, say so and ask
  before diverging - do not silently pick another library.

## Libraries to add (pin exact versions, own vendor chunks)
- `@tanstack/react-query` v5 (+ `@tanstack/react-query-devtools` dev-only)
- `motion` (Framer Motion) v11
- `@tanstack/react-virtual` v3
- dev-only: `rollup-plugin-visualizer`, `@welldone-software/why-did-you-render`,
  `web-vitals`
Do **not** add Redux/Zustand/Jotai. Auth stays `getCurrentUser()` wrapped in a
`useSyncExternalStore`-based `useAuth()` hook.

## Definition of done (per the plan section 2)
- initial JS < 250 KB gz, route chunks < 150 KB gz, `xlsx`/`recharts`/`jspdf`
  only in the chunks that use them
- INP < 200 ms on tasks board + PMG dashboard (6x CPU throttle), LCP < 2.0 s on
  `/dashboard` cold
- toggling one task re-renders that row + drawer only (Profiler "highlight
  updates" proves it)
- no horizontal body scroll at 360 px; sidebar collapses under `md`; tables
  scroll in their own container
- one type scale (titles unchanged, body band ~13-14 px); controls on one
  height/padding scale; min 32 px targets; chips/menu items >= `px-2.5 py-1.5`
- one `motion.ts` variant lib + `<Reveal>`/`<Stagger>`; route transitions;
  entrance choreography (shell -> primary -> secondary -> list stagger);
  reduced-motion honoured; only `transform`/`opacity` animate

## Start here
1. `git log --oneline origin/main..HEAD | head` - confirm a clean tree.
2. Phase 0: add the measurement tooling, capture Lighthouse + `vite build`
   chunk sizes + React Profiler commit counts for `/dashboard`, `/tasks`,
   `/pmg-dashboard`, and fill in section 1 of
   `docs/reference/frontend-performance-plan.md`. Commit
   `chore(frontend): perf measurement tooling + baseline numbers`.
3. Post the baseline numbers back to the user and wait for a go before Phase 1,
   unless they already said run all phases.

## Local dev
```
cd Frontend
npm install
npm run dev        # vite
npx tsc -b         # typecheck gate
npx vite build     # build gate
```
Backend for full-stack testing: see `docs/reference/next-session-prompt.md`
section 4 (scratch DB on :55432, server on :5099).

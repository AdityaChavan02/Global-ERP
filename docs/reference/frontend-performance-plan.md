# Global-ERP - Frontend performance, responsiveness & motion overhaul

Status: PLAN (not started). Owner: next session. Scope: `Frontend/` only.
The API/data-layer parts touch `rag_backend/src/routes/*` read endpoints for
shape, not logic.

---

## 0. Why (user's words)

1. The site must be **responsive** (works down to a phone width).
2. **Every text size except titles should be medium-small**; buttons scaled
   down proportionately; interactive text / chips / buttons need enough
   **padding** so nothing looks cramped.
3. The code should be **sharper**, the build/runtime **leaner and faster** -
   "it is taking too much time to render".
4. **Granular re-rendering**: a data change should re-render the one component
   that shows that data, not the whole product.
5. **Smooth, professional, cinematic animation** - the *sequence* of what
   animates in and the *timing* (both duration and order) matter. "Flowy like
   in the movies", not haphazard.

---

## 1. Baseline (measured 2026-09-03, before any work)

| Fact | Evidence | Cost |
|---|---|---|
| **No route code-splitting.** All ~60 route components imported eagerly in `routes.tsx` (`PMGDashboard` alone ~2700 lines; `AdminDashboard`, `VendorManagementDashboard`, every dept dashboard). | `Frontend/src/app/routes.tsx:1-159` - all static `import` | One giant JS bundle parsed/evaluated on first paint; every navigation already has its code in memory but the user paid for all of it up front. |
| **No server-cache / data layer.** 94 components do `useEffect` + `fetch`; no dedupe, no cache, no background revalidation. | `grep useEffect src/app/components` = 94 files | Re-fetch on every mount, waterfalls, no shared state -> a data change in one place cannot notify another; components refetch instead. |
| **Heavy libs in the main bundle.** `xlsx ^0.18.5` (~400 KB gz), `recharts ^2.15.4`, `jspdf ^2.5.1` statically imported. | `Frontend/package.json` | Parsed on load even for users who never export a spreadsheet. |
| **Polling storms.** `ChannelsPage` (interval), `NotificationBell` 60 s, `NotificationToaster` (`POLL_MS`), `VendorManagementDashboard` 30 s, `ExportVendorRegistrationForm`/`VendorRegistrationForm` 60 s autosave. | `grep setInterval src/app` | Each poll is a full component re-render + network; several run concurrently regardless of tab visibility. |
| **1 Hz whole-drawer re-render.** `TaskDrawer` runs `setInterval(() => setNowTick(Date.now()), 1000)` just to refresh a relative-time string. | `Frontend/src/app/components/tasks/TaskDrawer.tsx:67` | The entire drawer subtree reconciles every second while open. |
| **~1085 eslint errors** (pre-existing debt): `no-explicit-any`, `react-hooks/set-state-in-effect` (cascading renders), unused vars. | `npx eslint .` | `set-state-in-effect` specifically = double renders on mount across many screens. |
| No `React.memo` / `useMemo` discipline on list rows; no virtualization anywhere; big tables (tasks, PMG deliverables, employee master) render every row. | code scan | O(rows) DOM + reconcile on every parent render. |
| Only provider is `ThemeProvider`; auth is `getCurrentUser()` from localStorage (not context). | `Frontend/src/main.tsx` | Good: no global auth re-render. Bad: no reactivity, and `localStorage` reads scattered. |
| No animation system. Ad-hoc `transition-colors` only. No route transitions, no entrance choreography, no `prefers-reduced-motion` handling. | code scan | Screens "pop" in; navigation is instant-but-jarring. |

**Deliverable of Phase 0 (below): replace this table with real numbers** -
Lighthouse LCP/INP/CLS, main-bundle KB, React Profiler commit counts for the
5 hottest screens, `why-did-you-render` output.

### Bundle - measured from `vite build`

| | before | after route-splitting (PR #127) |
|---|---|---|
| main entry chunk | **4,381 kB / 1,146 kB gz** | **708 kB / 200 kB gz** |
| JS chunks total | ~13 | 190+ (one per route + shared) |
| heavy libs (recharts 378 kB, jspdf 341 kB, html2canvas 200 kB, xlsx via vendorExcelGenerator 285 kB) | all in the main chunk | own chunks, loaded on use |
| the four giants (PMGDashboard 330, ExportDashboard 178, VendorMgmt 136, AdminDashboard) | in the main chunk | own chunks |

Still over the 250 kB-gz target - next: Phase 2 `manualChunks` for the
react / react-router vendor split, and lazy the heavy libs at their call
sites (they still pull into whichever route chunk imports them first).
A separate issue: `image-19` is a **6.8 MB PNG** bundled as an asset.

---

## 2. Target (definition of done)

- **Bundle**: initial JS < 250 KB gz; each route chunk < 150 KB gz; `xlsx` /
  `recharts` / `jspdf` only in the chunks that use them.
- **INP** < 200 ms on the tasks board and PMG dashboard (mid-tier laptop,
  6x CPU throttle). **LCP** < 2.0 s on `/dashboard` cold.
- **Granular render**: changing one task's status re-renders that row + its
  drawer, nothing else on the board (verified with Profiler "highlight
  updates").
- **Responsive**: no horizontal body scroll and all controls usable at 360 px;
  sidebar collapses to a drawer under `md`; every table scrolls inside its own
  container.
- **Type/controls**: one type scale, titles unchanged, body/label/caption band
  ~13-14 px, controls on a single height/padding scale, min 32 px touch target,
  chips/menu items never below `px-2.5 py-1.5`.
- **Motion**: one `motion.ts` variant library + `<Reveal>` / `<Stagger>`
  primitives; route transitions; entrance choreography (shell -> primary ->
  secondary -> list stagger); every animation respects
  `prefers-reduced-motion`; only `transform`/`opacity` animate.

---

## 3. Decisions (locked unless the next session objects with a reason)

| Choice | Pick | Why |
|---|---|---|
| Server-cache / data layer | **TanStack Query v5** (`@tanstack/react-query`) | Per-key subscriptions (the granular-render fix), request dedupe, background revalidation, `staleTime` kills the polling storms, devtools. Pin exact version. |
| Animation | **Framer Motion** (`motion` package, v11) | `AnimatePresence` for route/element exit, `staggerChildren`/`delayChildren` for choreography, `layout` for FLIP list moves, first-class reduced-motion. |
| List virtualization | **`@tanstack/react-virtual` v3** | Headless, ~4 KB, works with the existing table markup. Applied only to the 3-4 lists that need it. |
| Global client state | **none new** - keep `getCurrentUser()`, wrap it in a tiny `useAuth()` hook backed by a `useSyncExternalStore` over localStorage. No Redux/Zustand. | Auth rarely changes; adding a store is scope creep. |
| Type/spacing | **token layer only** (`theme.css` + `aesthetic.css` + the `Button`/`Badge` primitives). No per-screen size edits beyond removing now-redundant overrides. | One diff, reviewable, no logic risk. |

---

## 4. Phased rollout

Each phase is its own set of small commits. **Gate every commit** (section 6).
Phases 3-5 are className/token/wrapper only - **no business-logic change**.

### Phase 0 - Measure (0.5 day, 1 commit: tooling only)
- Add dev-only tooling: `@tanstack/react-query` devtools (later), `rollup-plugin-visualizer`, `@welldone-software/why-did-you-render` (dev entry only, tree-shaken from prod).
- Add `web-vitals` reporting to console in dev.
- Record: Lighthouse (`/dashboard`, `/tasks`, `/pmg-dashboard` cold + warm), `vite build` chunk sizes, Profiler commit counts while (a) idle on the board, (b) toggling one task.
- Write the numbers into section 1 of this file. **No app-code change.**
- Commit: `chore(frontend): perf measurement tooling + baseline numbers`.

### Phase 1 - Data layer (2-3 days)
- Install TanStack Query; add `QueryClientProvider` in `main.tsx` with sane
  defaults (`staleTime: 30_000`, `refetchOnWindowFocus: true`, `retry: 1`).
- Build `src/app/lib/queryKeys.ts` (one namespace per resource) and thin
  `useXxxQuery` / `useXxxMutation` hooks per domain, wrapping the existing
  `services/*Api.ts` functions (do **not** rewrite the fetch layer).
- Migrate, in this order (hottest first), replacing `useEffect`+`fetch`+local
  state with a query hook: notifications + reminders, tasks board + drawer,
  `/dashboard`, PMG dashboard, HR dashboard, channels.
- Delete the manual `setInterval` polls; replace with `refetchInterval` on the
  specific query, gated by `document.visibilityState` (Query does this) and by
  whether the panel is open.
- Mutations use `onMutate` optimistic updates + `invalidateQueries` on the
  **specific key** - this is what makes one data change touch one component.
- `TaskDrawer` 1 Hz tick -> move the relative-time label into a tiny isolated
  `<LiveRelativeTime>` component that owns its own interval, or drop to a
  30 s tick. The drawer stops re-rendering every second.
- Commits: one per migrated domain, e.g. `refactor(notifications): move the panel onto a cached query`.

### Phase 2 - Render hygiene & bundle (2-3 days)
- **Route code-splitting**: convert every `routes.tsx` entry to
  `lazy(() => import(...))` + a `<Suspense>` boundary in `AppShell` with a
  branded skeleton. Group public token pages into their own lazy chunk.
- **Lazy heavy libs**: `xlsx`, `jspdf`, `recharts` behind dynamic `import()`
  at the call site (export buttons, chart panels). Charts get a lightweight
  loading placeholder.
- `vite.config.ts` `build.rollupOptions.output.manualChunks`: split `react`,
  `framer-motion`, `@tanstack/*`, charts, into stable vendor chunks.
- **Memo pass** on the 3-4 big lists: `React.memo` the row component, stable
  `useCallback` handlers, `useMemo` derived arrays, correct `key` (never index
  where rows reorder).
- **Virtualize** tasks board columns, PMG deliverables table, employee master
  table with `@tanstack/react-virtual`.
- `useDeferredValue` / `useTransition` on the search/filter inputs that
  currently filter large lists synchronously on each keystroke.
- Fix `react-hooks/set-state-in-effect` in the touched files (derive state,
  don't `setState` in an effect body) - only the files this phase edits.
- Commits: `perf(frontend): lazy-load routes`, `perf(frontend): defer xlsx/jspdf/recharts`, `perf(tasks): memoize + virtualize the board`, ...

### Phase 3 - Type scale, controls, density (1 day, 1-2 commits, tokens only)
- In `aesthetic.css`, set the non-title band to medium-small and keep titles:
  - `--fs-caption ~11.5px`, `--fs-label ~12.5px`, `--fs-body ~13.5px`,
    `--fs-section ~15px` (unchanged-ish), `--fs-page-title` / `--fs-display`
    **unchanged** (titles stay).
  - Line-heights re-checked so smaller text stays readable (>= 1.45 for body).
- `Button` primitive: default size -> current `sm` metrics; introduce
  `--control-h` (32 px), `--control-px` (12 px), `--control-gap` (6 px);
  every variant/size reads these. `Input`, `Select`, `Badge`, dropdown items
  align to the same scale.
- Spacing floors: chips/badges/menu items min `px-2.5 py-1.5`; icon-only
  buttons 32x32 with the icon at 16-18 px; card padding min `p-4`.
- Add a single `data-density` hook on `<html>` (`comfortable` default,
  `compact` optional) that scales `--control-h` and `--space-*` - future
  tunability, ship `comfortable`.
- Sweep out now-redundant per-element `text-sm`/`text-xs`/`font-bold` that the
  token change makes moot (mechanical, className-only, continues the
  `4358de2` sweep). **No JSX structure change.**
- Visual-regression check: screenshot the 8 top screens before/after, eyeball.
- Commit: `style(frontend): medium-small type scale + unified control sizing`.

### Phase 4 - Responsive pass (1-2 days, className only)
- `AppShell`: sidebar becomes an off-canvas drawer under `md`
  (`lg:static lg:translate-x-0`), hamburger in the top bar, Copilot panel
  full-screen sheet on mobile.
- Audit every `min-w-[...]`, fixed `w-[...]`, and un-wrapped `<table>`; wrap
  tables in `overflow-x-auto`; convert fixed grids to responsive
  `grid-cols-1 md:grid-cols-2 xl:grid-cols-3`.
- Dialog/drawer: `w-full` on mobile, `sm:max-w-[...]` above (generalize the
  pattern already in `NotificationBell`).
- Use `min-h-dvh` not `min-h-screen`; add `env(safe-area-inset-*)` padding to
  the shell.
- Manual test matrix: 360 / 414 / 768 / 1024 / 1440.
- Commits: `style(shell): collapsible sidebar + mobile Copilot sheet`, `style(frontend): responsive tables + grids`.

### Phase 5 - Motion system (2-3 days)
- `src/app/lib/motion.ts`: motion tokens (durations `120/200/320/480`,
  easings `easeOutQuart [0.165,0.84,0.44,1]`, spring presets, stagger `50ms`)
  and a variant library: `fadeInUp`, `fade`, `scaleIn`, `staggerContainer`,
  `pageTransition`, `drawerSlide`, `listItem`.
- Primitives: `<Reveal variant delay>` and `<Stagger>` (wrap Framer Motion,
  read the tokens, auto-disable under `prefers-reduced-motion` via
  `useReducedMotion`).
- **Route transitions**: `AnimatePresence mode="popLayout"` in `AppShell`
  around `<Outlet />`; cross-fade + 8 px Y, 200 ms out / 260 ms in, never a
  full slide.
- **Entrance choreography** per screen: shell chrome is instant; page title +
  primary panel `fadeInUp` at 0 ms; secondary panels at +80 ms;
  list/table rows `<Stagger>` at +140 ms, 50 ms step, cap the stagger at ~12
  items then the rest appear together.
- Skeleton -> content: cross-fade + slight blur-up, not a pop.
- List add/remove/reorder: `layout` prop + `AnimatePresence` on rows (tasks
  board, notifications).
- Micro-interactions: button `whileTap={{ scale: 0.98 }}`, card `whileHover`
  lift 2 px, dropdown/drawer spring-in from the token presets.
- Rule: animate **only** `transform` + `opacity`; no `width`/`top`/`height`
  animation; `AnimatePresence` exit only where it reads well.
- Apply to: `AppShell`, `/dashboard`, tasks board, notifications panel, PMG
  dashboard, the hiring/public pages. Leave the rest for a follow-up.
- Commits: `feat(frontend): motion token library + Reveal/Stagger primitives`, `feat(shell): route transitions + entrance choreography`, ...

### Phase 6 - Guardrails (0.5 day)
- `vite build` bundle-size check in CI (fail if initial chunk > budget).
- Lighthouse CI on `/dashboard` + `/tasks` (assert LCP/INP/CLS budgets).
- Add `why-did-you-render` note + a short `docs/reference/frontend-perf-playbook.md`
  (how to add a query, a route, a motion variant).
- Commit: `chore(ci): bundle-size + Lighthouse budgets`.

---

## 5. Risks / watch-outs

- **TanStack Query migration is where regressions hide.** Migrate one domain
  per commit, run the app, diff behaviour. Keep `services/*Api.ts` untouched.
- Route lazy-loading + `getCurrentUser()` redirect guards: make sure the
  `<Suspense>` fallback doesn't flash before the auth redirect fires.
- Framer Motion adds ~40 KB gz - it goes in its own vendor chunk and must be
  justified by the route-transition + choreography win. If the next session
  judges it too heavy, fall back to a CSS-variable + `@keyframes` +
  `IntersectionObserver` `<Reveal>` (no lib) and lose only `layout` FLIP.
- The type-scale change will make some dense screens look empty - that is the
  point (padding), but check the PMG matrix and payslip tables don't break
  layout.
- `prefers-reduced-motion` must be tested (OS setting) - not optional.
- Do not regress the 3 backend flow tests or the frontend gates.

---

## 6. Gates (every commit, from the standing rules)

- `cd Frontend && npx tsc -b` exit 0.
- `npx vite build` prints "built"; note the chunk sizes in the commit body for
  perf commits.
- `npx eslint <changed files>` error count must not increase vs `git show
  <base>:<file>`. New files: zero `any`, zero `set-state-in-effect`.
- ASCII only, no AI-slop phrasing, no `Co-Authored-By` unless the harness says.
- Phases 3/4 (tokens, responsive) and the className parts of 5: **no logic or
  JSX-structure change**, className/token/wrapper only.
- Backend flow tests still 32 / 17 / 28 if anything under `rag_backend/` is
  touched (only read-endpoint shape, if at all).

---

## 7. Commit-message note (user instruction)

The user asked that the commit landing *this plan* "say only something about
APIs". Land the plan doc + the exec prompt under a single docs commit whose
subject references the API/data-layer scope, e.g.
`docs(reference): API data-layer + frontend render/motion plan`. The
implementation phases above carry their own honest subjects.

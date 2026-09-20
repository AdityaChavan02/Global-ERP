# Global-ERP Design System

All Global-ERP UI is built from **shadcn/ui primitives** (`Frontend/src/app/components/ui/`)
styled through a **token layer** (`Frontend/src/styles/aesthetic.css` on top of
`theme.css`). Nothing hand-rolls a colour, a size, a radius, or a modal.

`npm run lint` **fails** on a raw hex colour, an arbitrary `text-[Npx]`,
an arbitrary `rounded-[…]`, or a Tailwind `slate/gray/zinc` ramp literal
anywhere under `src/app` (except `components/ui/`, the primitives themselves).

## Colour — use tokens, never literals

| Purpose | Token utilities |
|---|---|
| Page background | `bg-background` |
| Card / panel surface | `bg-card` · border `border-border` |
| Subtle zone (filters, table head, hint box) | `bg-muted` / `bg-muted/50` |
| Body text | `text-foreground` |
| Secondary / helper text | `text-muted-foreground` (or `/70`, `/50` fainter) |
| Brand accent (indigo #010073) | `bg-primary` `text-primary` `border-primary` `ring-primary` |
| Confirm / positive green (#0dc74b) | `bg-brand-2` `text-brand-2` |
| Status | `text-good` / `text-warn` / `text-crit` and `bg-good-soft` etc. |
| Chart series | `--chart-1` … `--chart-6` (via `chart.tsx`) |

Semantic status colour (`good`/`warn`/`crit`) is **separate** from the brand
accent — a "success" badge is `good`, not `primary`.

## Typography — role, not size

Pass a **role class**, never a raw `text-*` size. Each role fixes size +
weight + line-height; use is consistent product-wide.

| Role | Use |
|---|---|
| `text-display` | dashboard hero number / headline |
| `text-page-title` | the one title per screen |
| `text-section` | card headers, panel headers, dialog titles |
| `text-body` | reading text, table cells, inputs |
| `text-label` | form labels, button text, table actions |
| `text-caption` | helper text, timestamps, metadata |
| `text-overline` | uppercase grouping labels, table column heads |
| `text-metric` | KPI values (mono, tabular figures) |

Add `.tabular` to any digits that line up in a column. Currency goes through
one `formatINR()`-style helper.

## Spacing · radius · elevation · motion

- **Spacing** — `--space-1…8` (4px rhythm) via `p-*` / `gap-*`; page padding is `p-gutter`.
- **Radius** — `rounded-field` (inputs, buttons, chips), `rounded-card` (cards, panels, dialogs), `rounded-pill` (badges, avatars). No `rounded-lg`/`xl`/arbitrary.
- **Elevation** — `shadow-flat` (resting card), `shadow-raised` (popover, sticky bar), `shadow-overlay` (dialog, sheet). No bespoke shadows.
- **Motion** — `duration-fast` (120ms: hover, press), `duration-base` (200ms: menus, tabs), `duration-slow` (320ms: dialogs, routes). `.animate-in-rise` (staggered card entrance, set `style={{ "--i": index }}`). Everything respects `prefers-reduced-motion`.

## Components — the primitive is canonical

Never hand-roll what a primitive covers:

| Instead of | Use |
|---|---|
| `<div class="bg-card rounded-card border shadow-flat">` | `<Card>` / `<CardHeader>` / `<CardContent>` |
| native `<select>` | `<Select>` |
| `fixed inset-0` overlay | `<Dialog>` (or `<Sheet>` for side panels) |
| hand-styled `<table>` | `<Table>` / `<TableHeader>` / `<TableRow>` / `<TableCell>` |
| `alert()` / inline error `<div>` | `toast()` (`sonner` + `notify.ts`) |
| `<span class="px-2 py-0.5 rounded-full text-xs">` | `<Badge variant="success | warning | critical | …">` |
| bespoke tab strip | `<Tabs>` |
| hand-rolled loading state | `<Skeleton>` |

## Rollout status

The token layer, the enforcement rules, the primitive polish, and the Finance
cluster are done. Remaining screens are migrated one per commit against this
vocabulary — className/JSX only, never logic, API, or flow. See the
implementation plan artifact for the phase list.

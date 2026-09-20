# Icon usage (Block D1)

One icon library, one sizing scale, one way to size. Written 2026-09-08
during the Phase F pass.

## Library

**`lucide-react` only.** ~113 files import it. Nothing else (no
`react-icons`, no inline hand-drawn `<svg>` paths for standard glyphs, no
Phosphor except the two-tier nav rail which is a deliberate exception -
see `RailIcons.tsx`).

Import named: `import { Search, X, Check } from "lucide-react";`

## Sizing - the scale

Size an icon with **Tailwind width/height classes**, never the `size=`
prop, and never both. Three steps, matched to the text next to the icon:

| Class | px | Use |
|-------|----|----|
| `w-3 h-3` | 12 | dense chips, inline-with-caption, tag pills |
| `w-3.5 h-3.5` | 14 | the default for buttons, row actions, menu items, labels |
| `w-4 h-4` | 16 | section headers, standalone controls, card titles |
| `w-5 h-5` | 20 | page-level affordances, the nav rail, empty-state art |

`w-3.5 h-3.5` is the workhorse - reach for it unless the icon clearly
belongs one step up or down.

Anything `w-6`+ is illustration, not UI - keep it to empty states and
splash art.

## Rules

- **No `size={N}` prop.** `<Search className="w-3.5 h-3.5" />`, not
  `<Search size={14} />`. The Phase F sweep converted every existing
  `size={N}` (16 -> `w-4 h-4`, 14/15 -> `w-3.5 h-3.5`, 20-23 -> `w-5 h-5`,
  12 -> `w-3 h-3`).
- **Never `size=` and `className` on the same icon.** One or the other,
  and it's always `className`.
- **Colour comes from `text-*` tokens**, never a raw Tailwind scale
  (`text-green-500`), never a hex. `text-muted-foreground`, `text-primary`,
  `text-good`, `text-warn`, `text-destructive`.
- **`strokeWidth` only when you mean it.** Default is fine; `row-actions`
  uses `strokeWidth={2}` for a touch more weight at 14px. Don't sprinkle it.
- **Decorative icons don't need a label**; icon-only buttons need
  `aria-label`.
- A leading icon in a button sits in the button's own flex gap - don't add
  `mr-1.5` etc., the `Button` primitive handles the gap.

## Where the primitives already handle it

- `ui/row-actions.tsx` - the action-icon vocabulary (trash = destructive,
  check = good, eye = preview, download, paper-plane = send, three-dot =
  more). Use `RowActions` / `RowAction`, don't hand-roll these.
- `ui/button.tsx` - icon + label spacing.
- `shell/RailIcons.tsx` - the two-tier nav rail's Phosphor set (the one
  place that isn't lucide).

## Audit snapshot (2026-09-08, pre-sweep)

- 113 files import `lucide-react`.
- 144 `size={N}` props across 19 files - **all converted** in the Phase F
  D1 pass (`ui/icon-size-standardise`).
- Raw `text-{colour}-500` on icons found in `ActivityTimeline.tsx` - swept
  to tokens in the same pass.
- `w-3.5 h-3.5` was already the most common size (~205 uses) - the scale
  above formalises what the codebase already leaned toward.

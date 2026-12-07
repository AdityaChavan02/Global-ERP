import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, CheckCircle2, Info, Flame, type LucideIcon } from "lucide-react";

/**
 * One look for every chart in the product: soft gradients, rounded marks, a gentle draw-in on load, and colour that means something.
 * Colour is chosen for what the person should feel and do:
 *   rose  = act now          amber = look at this soon
 *   green = well done, keep going       indigo / sky / violet = calm information
 * Colour is never the only signal: urgent things also carry words, an icon, or a number.
 */
export type Tone = "indigo" | "sky" | "violet" | "teal" | "green" | "amber" | "rose" | "slate";

export const TONE: Record<Tone, { from: string; to: string; solid: string; soft: string; text: string }> = {
  indigo: { from: "#4338ca", to: "#818cf8", solid: "#5b5bd6", soft: "rgba(91,91,214,0.12)", text: "#4338ca" },
  sky:    { from: "#0369a1", to: "#38bdf8", solid: "#0ea5e9", soft: "rgba(14,165,233,0.12)", text: "#0369a1" },
  violet: { from: "#6d28d9", to: "#a78bfa", solid: "#8b5cf6", soft: "rgba(139,92,246,0.12)", text: "#6d28d9" },
  teal:   { from: "#0f766e", to: "#2dd4bf", solid: "#14b8a6", soft: "rgba(20,184,166,0.12)", text: "#0f766e" },
  green:  { from: "#047857", to: "#34d399", solid: "#10b981", soft: "rgba(16,185,129,0.13)", text: "#047857" },
  amber:  { from: "#b45309", to: "#fbbf24", solid: "#f59e0b", soft: "rgba(245,158,11,0.14)", text: "#b45309" },
  rose:   { from: "#be123c", to: "#fb7185", solid: "#f43f5e", soft: "rgba(244,63,94,0.12)", text: "#be123c" },
  slate:  { from: "#475569", to: "#cbd5e1", solid: "#94a3b8", soft: "rgba(148,163,184,0.16)", text: "#475569" },
};
export const SERIES: Tone[] = ["indigo", "teal", "amber", "violet", "sky", "rose"];

const GRID = "color-mix(in srgb, var(--border) 70%, transparent)";
const AXIS = { fontSize: 11, fill: "var(--muted-foreground)" } as const;
/** "1 person", "3 people". */
export const ppl = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
export const inr = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;
export const short = (v: number) => (v >= 10000000 ? `₹${(v / 10000000).toFixed(2)}Cr` : v >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : v >= 1000 ? `₹${(v / 1000).toFixed(1)}k` : `₹${Math.round(v)}`);
export const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });

/** Gradients the charts below fill with. A plain element, not a component: Recharts drops custom components placed inside a chart. */
export const gradientDefs = (
    <defs>
      {(Object.keys(TONE) as Tone[]).map((k) => (
        <g key={k}>
          <linearGradient id={`viz-bar-${k}`} x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stopColor={TONE[k].from} /><stop offset="100%" stopColor={TONE[k].to} /></linearGradient>
          <linearGradient id={`viz-hbar-${k}`} x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={TONE[k].from} /><stop offset="100%" stopColor={TONE[k].to} /></linearGradient>
          <linearGradient id={`viz-area-${k}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={TONE[k].solid} stopOpacity={0.38} /><stop offset="100%" stopColor={TONE[k].solid} stopOpacity={0} /></linearGradient>
        </g>
      ))}
    </defs>
);

const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const DRAW = { isAnimationActive: !reduced(), animationDuration: 900, animationEasing: "ease-out" as const };

/** A number that counts up to its value when it appears. */
export function useCountUp(value: number, ms = 800) {
  const [v, setV] = useState(reduced() ? value : 0);
  const from = useRef(0);
  useEffect(() => {
    if (reduced()) { setV(value); return; }
    const start = performance.now(); const a = from.current; let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms); const e = 1 - Math.pow(1 - p, 3);
      setV(a + (value - a) * e); if (p < 1) raf = requestAnimationFrame(tick); else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return v;
}
export function Num({ value, format = (x: number) => String(Math.round(x)) }: { value: number; format?: (x: number) => string }) {
  return <>{format(useCountUp(value))}</>;
}

/** The tooltip every chart shares. */
export function Tip({ active, payload, label, format }: { active?: boolean; payload?: { name?: string; value?: number | string; color?: string; payload?: { fill?: string } }[]; label?: string | number; format?: (v: number, name?: string) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border bg-card/95 px-3 py-2 shadow-lg backdrop-blur" style={{ fontSize: 12 }}>
      {label !== undefined && label !== "" && <div className="mb-1 font-semibold text-foreground">{label}</div>}
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2 text-muted-foreground">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.payload?.fill && !String(p.payload.fill).startsWith("url") ? p.payload.fill : p.color }} />
          <span>{p.name}</span>
          <span className="ml-auto pl-3 font-semibold tabular text-foreground">{typeof p.value === "number" && format ? format(p.value, p.name) : p.value}</span>
        </div>
      ))}
    </div>
  );
}

/** A framed block with a title; arrives with a soft rise, staggered by `delay`. */
export function Panel({ title, subtitle, action, children, delay = 0, className = "" }: { title?: string; subtitle?: string; action?: ReactNode; children: ReactNode; delay?: number; className?: string }) {
  return (
    <section className={`viz-in rounded-3xl border border-border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_8px_24px_-12px_rgb(0_0_0/0.10)] ${className}`} style={{ animationDelay: `${delay}ms` }}>
      {(title || action) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h3 className="text-label font-semibold text-foreground">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-caption text-muted-foreground">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

const ICON: Record<"urgent" | "warn" | "good" | "info", { Icon: LucideIcon; tone: Tone; label: string }> = {
  urgent: { Icon: Flame, tone: "rose", label: "Needs action now" },
  warn: { Icon: AlertTriangle, tone: "amber", label: "Look at this soon" },
  good: { Icon: CheckCircle2, tone: "green", label: "Going well" },
  info: { Icon: Info, tone: "indigo", label: "Good to know" },
};
/** What the numbers mean and what to do next. Urgent ones are loud, good news is warm, the rest is calm. */
export function Insight({ kind, title, children, action, delay = 0 }: { kind: "urgent" | "warn" | "good" | "info"; title: string; children?: ReactNode; action?: ReactNode; delay?: number }) {
  const { Icon, tone, label } = ICON[kind]; const c = TONE[tone];
  return (
    <div role={kind === "urgent" ? "alert" : "note"} className={`viz-in flex items-start gap-3 rounded-2xl border p-4 ${kind === "urgent" ? "viz-pulse" : ""}`} style={{ background: c.soft, borderColor: `color-mix(in srgb, ${c.solid} 40%, transparent)`, animationDelay: `${delay}ms` }}>
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: c.solid, color: "#fff" }}><Icon className="h-4 w-4" aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <div className="text-overline" style={{ color: c.text }}>{label}</div>
        <div className="text-body font-semibold text-foreground">{title}</div>
        {children && <div className="mt-0.5 text-caption text-muted-foreground">{children}</div>}
        {action && <div className="mt-2 flex flex-wrap gap-2">{action}</div>}
      </div>
    </div>
  );
}

/** A headline number: counts up, shows change against before, and says in words whether that is good. */
export function Stat({ label, value, format, delta, goodWhen = "down", hint, tone = "indigo", delay = 0 }: {
  label: string; value: number; format?: (x: number) => string; delta?: number | null; goodWhen?: "up" | "down"; hint?: string; tone?: Tone; delay?: number;
}) {
  const better = delta == null || delta === 0 ? null : goodWhen === "up" ? delta > 0 : delta < 0;
  const c = TONE[tone];
  return (
    <div className="viz-in relative overflow-hidden rounded-2xl border border-border bg-card p-4" style={{ animationDelay: `${delay}ms` }}>
      <span className="absolute inset-x-0 top-0 h-1" style={{ background: `linear-gradient(90deg, ${c.from}, ${c.to})` }} />
      <div className="text-overline text-muted-foreground">{label}</div>
      <div className="mt-1.5 text-display font-semibold leading-none tabular text-foreground"><Num value={value} format={format} /></div>
      {delta != null && delta !== 0 && (
        <div className="mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption font-semibold" style={{ background: better ? TONE.green.soft : TONE.amber.soft, color: better ? TONE.green.text : TONE.amber.text }}>
          {delta > 0 ? "▲" : "▼"} {Math.abs(delta)}%<span className="font-normal opacity-80">vs last month</span>
        </div>
      )}
      {hint && <div className="mt-1.5 text-caption text-muted-foreground">{hint}</div>}
    </div>
  );
}

/** Rows of labelled bars that fill in on load: the clearest way to compare people, departments or stages. */
export function MeterRows({ rows, format = (v: number) => String(v), max, urgentBelow, goodFrom }: {
  rows: { label: string; value: number; note?: string; tone?: Tone; onClick?: () => void }[]; format?: (v: number) => string; max?: number; urgentBelow?: number; goodFrom?: number;
}) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => {
        const tone: Tone = r.tone ?? (urgentBelow !== undefined && r.value < urgentBelow ? "rose" : goodFrom !== undefined && r.value >= goodFrom ? "green" : "indigo");
        const Row = r.onClick ? "button" : "div";
        return (
          <li key={r.label}>
            <Row {...(r.onClick ? { type: "button" as const, onClick: r.onClick } : {})} className={`block w-full text-left ${r.onClick ? "group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40" : ""}`}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-caption">
              <span className="min-w-0 truncate font-medium text-foreground">{r.label}</span>
              <span className="shrink-0 tabular text-muted-foreground">{r.note ? `${r.note}  ` : ""}<span className="font-semibold text-foreground">{format(r.value)}</span></span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full" style={{ background: TONE.slate.soft }}>
              <div className="viz-fill h-full rounded-full" style={{ width: `${Math.max(2, (r.value / top) * 100)}%`, background: `linear-gradient(90deg, ${TONE[tone].from}, ${TONE[tone].to})`, animationDelay: `${i * 60}ms` }} />
            </div>
            </Row>
          </li>
        );
      })}
    </ul>
  );
}

/** A ring that draws itself to a percentage, with the number inside. */
export function Ring({ percent, tone = "indigo", label, size = 120 }: { percent: number; tone?: Tone; label?: string; size?: number }) {
  const id = useId().replace(/:/g, ""); const c = TONE[tone]; const r = 44; const circ = 2 * Math.PI * r; const p = Math.max(0, Math.min(100, percent));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`${Math.round(p)} percent${label ? ` ${label}` : ""}`}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor={c.from} /><stop offset="100%" stopColor={c.to} /></linearGradient></defs>
        <circle cx="50" cy="50" r={r} fill="none" stroke={TONE.slate.soft} strokeWidth="10" />
        <circle className="viz-ring" cx="50" cy="50" r={r} fill="none" stroke={`url(#${id})`} strokeWidth="10" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - p / 100)} transform="rotate(-90 50 50)" style={{ ["--circ" as string]: circ }} />
      </svg>
      <div className="absolute text-center"><div className="text-section font-bold leading-none tabular text-foreground"><Num value={p} />%</div>{label && <div className="mt-1 text-caption text-muted-foreground">{label}</div>}</div>
    </div>
  );
}

/** Parts of a whole. */
export function Donut({ data, format, center, height = 200 }: { data: { name: string; value: number; tone?: Tone }[]; format?: (v: number) => string; center?: { value: string; label: string }; height?: number }) {
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          {gradientDefs}
          <Tooltip content={<Tip format={format} />} />
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={3} cornerRadius={8} stroke="none" {...DRAW}>
            {data.map((d, i) => <Cell key={d.name} fill={TONE[d.tone ?? SERIES[i % SERIES.length]].solid} />)}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      {center && <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><div className="text-section font-bold tabular text-foreground">{center.value}</div><div className="text-caption text-muted-foreground">{center.label}</div></div>}
      <ul className="sr-only">{data.map((d) => <li key={d.name}>{d.name}: {format ? format(d.value) : d.value}</li>)}</ul>
    </div>
  );
}

type Series = { key: string; name: string; tone?: Tone };

/** Rounded bars. `colorBy` lets a bar turn amber or rose when it crosses a line worth worrying about. */
export function Bars({ data, xKey, series, format, height = 240, stacked, layout = "horizontal", colorBy, target, yWidth, onBarClick, legend }: {
  data: Record<string, string | number | null>[]; xKey: string; series: Series[]; format?: (v: number, name?: string) => string; height?: number; stacked?: boolean;
  layout?: "horizontal" | "vertical"; colorBy?: (row: Record<string, string | number | null>) => Tone | undefined; target?: { value: number; label: string }; yWidth?: number;
  onBarClick?: (row: Record<string, string | number | null>) => void; legend?: boolean;
}) {
  const v = layout === "vertical";
  return (
    <div>
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={layout} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap={v ? "22%" : "26%"}>
          {gradientDefs}
          <CartesianGrid stroke={GRID} strokeDasharray="3 5" vertical={v} horizontal={!v} />
          {v ? <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} tickFormatter={format ? (x: number) => format(x) : undefined} allowDecimals={false} /> : <XAxis dataKey={xKey} tick={AXIS} axisLine={false} tickLine={false} interval={0} />}
          {v ? <YAxis type="category" dataKey={xKey} tick={AXIS} axisLine={false} tickLine={false} width={yWidth ?? 90} /> : <YAxis tick={AXIS} axisLine={false} tickLine={false} width={yWidth ?? 44} tickFormatter={format ? (x: number) => format(x) : undefined} allowDecimals={false} />}
          <Tooltip cursor={{ fill: TONE.slate.soft, radius: 8 }} content={<Tip format={format} />} />
          {target && <ReferenceLine {...(v ? { x: target.value } : { y: target.value })} stroke={TONE.amber.solid} strokeDasharray="5 4" label={{ value: target.label, fill: TONE.amber.text, fontSize: 11, position: "insideTopRight" }} />}
          {series.map((s, si) => (
            <Bar key={s.key} dataKey={s.key} name={s.name} stackId={stacked ? "s" : undefined} maxBarSize={v ? 22 : 44} cursor={onBarClick ? "pointer" : undefined}
              onClick={onBarClick ? (d: unknown) => onBarClick((d as { payload: Record<string, string | number | null> }).payload) : undefined}
              radius={stacked ? (si === series.length - 1 ? (v ? [0, 8, 8, 0] : [8, 8, 0, 0]) : 0) : (v ? [0, 8, 8, 0] : [8, 8, 0, 0])} {...DRAW} animationBegin={si * 120}>
              {data.map((row, i) => {
                const t = colorBy?.(row) ?? s.tone ?? SERIES[si % SERIES.length];
                return <Cell key={i} fill={`url(#viz-${v ? "hbar" : "bar"}-${t})`} />;
              })}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
    {legend && <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-caption text-muted-foreground">{series.map((s, i) => <li key={s.key} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: TONE[s.tone ?? SERIES[i % SERIES.length]].solid }} />{s.name}</li>)}</ul>}
    </div>
  );
}

/** A trend as a soft area under a smooth line. */
export function Trend({ data, xKey, series, format, height = 220, yDomain, target }: {
  data: Record<string, string | number | null>[]; xKey: string; series: Series[]; format?: (v: number, name?: string) => string; height?: number; yDomain?: [number | "auto" | ((m: number) => number), number | "auto" | ((m: number) => number)]; target?: { value: number; label: string };
}) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
          {gradientDefs}
          <CartesianGrid stroke={GRID} strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey={xKey} tick={AXIS} axisLine={false} tickLine={false} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} width={48} domain={yDomain} tickFormatter={format ? (x: number) => format(x) : undefined} />
          <Tooltip cursor={{ stroke: TONE.slate.solid, strokeDasharray: "4 4" }} content={<Tip format={format} />} />
          {target && <ReferenceLine y={target.value} stroke={TONE.amber.solid} strokeDasharray="5 4" label={{ value: target.label, fill: TONE.amber.text, fontSize: 11, position: "insideTopRight" }} />}
          {series.map((s, i) => {
            const t = s.tone ?? SERIES[i % SERIES.length];
            return <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={TONE[t].solid} strokeWidth={2.5} fill={`url(#viz-area-${t})`} connectNulls dot={{ r: 3, strokeWidth: 2, fill: "var(--card)", stroke: TONE[t].solid }} activeDot={{ r: 5 }} {...DRAW} />;
          })}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** What a page shows while it loads: the shape of what is coming, with a soft shimmer. */
export function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="viz-shimmer h-24 rounded-2xl" />)}</div>
      <div className="viz-shimmer h-64 rounded-3xl" />
      <div className="viz-shimmer h-40 rounded-3xl" />
    </div>
  );
}

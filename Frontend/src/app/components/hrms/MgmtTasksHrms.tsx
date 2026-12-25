import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { flexRender, getCoreRowModel, getExpandedRowModel, useReactTable, type ColumnDef, type ExpandedState } from "@tanstack/react-table";
import { AlertTriangle, CalendarDays, CheckCheck, Circle, Flag, Hourglass, Loader2, Columns3, List, MessageSquare, Plus, Trash2 } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Combobox } from "../ui/combobox";
import { DateTimePicker } from "../ui/date-time-picker";
import { DatePicker } from "../ui/date-picker";
import { useIsMobile } from "../ui/use-mobile";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";

import { askConfirm } from "../ui/confirm-dialog";
import { AddRow, Avatar, Caret, Chev, ChoiceMenu, NoteChat, PeoplePicker } from "./MgmtTaskControls";
interface Task {
  id: string; parentId: string | null; title: string; description: string; type: string; typeColor: string; priority: string; status: string; dueAt: string | null;
  pendingWith: { empNo: string; name: string }[]; createdByName: string; remindAt: string | null; remindEvery: string; notes: number;
}
interface Payload { data: Task[]; types: { name: string; color: string }[]; people: { empNo: string; name: string }[]; canCreate: boolean }

const STATUS = [
  { v: "TODO", l: "To do", c: "#64748b" }, { v: "DOING", l: "Doing", c: "#2563eb" }, { v: "ON_HOLD", l: "On hold", c: "#d97706" },
  { v: "AT_RISK", l: "At risk", c: "#dc2626" }, { v: "DONE", l: "Done", c: "#16a34a" },
] as const;
const meta = (v: string) => STATUS.find((s) => s.v === v) ?? STATUS[0];
const PRIORITY = [["URGENT", "Urgent", "#dc2626"], ["HIGH", "High", "#d97706"], ["MEDIUM", "Medium", "#2563eb"], ["LOW", "Low", "#64748b"]] as const;
const pcolor = (v: string) => PRIORITY.find((p) => p[0] === v)?.[2] ?? "#64748b";
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short" }) : "No date");
// The picker works in local "YYYY-MM-DDTHH:mm"; the server stores a moment in time.
const toLocal = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const toIso = (local?: string | null) => (local ? new Date(local).toISOString() : null);
const sel = "h-8 rounded-field border border-border bg-card px-2 text-caption text-foreground";
const Dot = ({ c }: { c: string }) => <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: c }} />;
/** A due date turns yellow as it nears and red when it is close or past. Finished tasks stay calm. */
const dueTone = (t: { dueAt: string | null; status: string }) => {
  if (!t.dueAt || t.status === "DONE") return "";
  const days = Math.ceil((new Date(t.dueAt).getTime() - Date.now()) / 86_400_000);
  return days <= 1 ? "text-crit font-medium" : days <= 3 ? "text-warn font-medium" : "";
};
const dateOnly = (iso: string | null) => (iso ? toLocal(iso).slice(0, 10) : "");
/** Changing only the date keeps any time already set; with none, the task is due at the end of that day. */
const withDate = (d: string, current: string | null) => new Date(`${d}T${current ? toLocal(current).slice(11) : "23:59"}`).toISOString();
const inDays = (n: number) => { const d = new Date(Date.now() + n * 86_400_000); d.setHours(23, 59, 0, 0); return d.toISOString(); };
const tint = (c: string) => ({ background: c + "1f", color: c });
const STATUS_ICON: Record<string, typeof Circle> = { TODO: Circle, DOING: Loader2, ON_HOLD: Hourglass, AT_RISK: AlertTriangle, DONE: CheckCheck };
/** "View by": which heading a task sits under, and where that heading comes in the list. */
const GROUPS = [["none", "None"], ["priority", "Priority"], ["due", "Due date"], ["status", "Status"], ["type", "Type"], ["person", "Pending with"]] as const;
const groupOf = (t: Task, by: string): { order: number; label: string; color: string } => {
  if (by === "priority") { const i = PRIORITY.findIndex((x) => x[0] === t.priority); return { order: -i, label: PRIORITY[i]?.[1] ?? t.priority, color: pcolor(t.priority) }; }
  if (by === "status") { const i = STATUS.findIndex((x) => x.v === t.status); return { order: i, label: meta(t.status).l, color: meta(t.status).c }; }
  if (by === "type") return { order: 0, label: t.type, color: t.typeColor };
  if (by === "person") return t.pendingWith.length ? { order: 0, label: t.pendingWith.map((w) => w.name).join(", "), color: "#2563eb" } : { order: 1, label: "Not tagged", color: "#64748b" };
  if (t.status === "DONE") return { order: 5, label: "Completed", color: "#16a34a" };
  if (!t.dueAt) return { order: 4, label: "No date", color: "#64748b" };
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  const days = Math.floor((new Date(t.dueAt).getTime() - midnight.getTime()) / 86_400_000);
  if (days < 0) return { order: 0, label: "Overdue", color: "#dc2626" };
  if (days === 0) return { order: 1, label: "Due today", color: "#d97706" };
  if (days < 7) return { order: 2, label: "Due in the next 7 days", color: "#d97706" };
  return { order: 3, label: "Later", color: "#2563eb" };
};
const grouped = <T extends Task>(list: T[], by: string): T[] => by === "none" ? list : [...list].sort((a, b) => { const x = groupOf(a, by), y = groupOf(b, by); return x.order - y.order || x.label.localeCompare(y.label); });
const colored = (c: string) => ({ background: c, color: "#fff", borderColor: c });

export default function MgmtTasksHrms() {
  const [p, setP] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<"list" | "board" | "calendar">("list");
  const [q, setQ] = useState("");
  const [by, setBy] = useState<string>(() => { try { return localStorage.getItem("tasks-view-by") ?? "none"; } catch { return "none"; } });
  const chooseBy = (v: string) => { setBy(v); try { localStorage.setItem("tasks-view-by", v); } catch { /* private mode */ } };
  const [phoneStatus, setPhoneStatus] = useState("TODO");
  const [day, setDay] = useState(() => new Date());
  const [fType, setFType] = useState("");
  const [fPriority, setFPriority] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [fWho, setFWho] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });

  const load = useCallback(async () => {
    try { setP(await request<Payload & { success: boolean }>("/mgmt-tasks")); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load."); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const all = p?.data ?? [];
  const byId = useMemo(() => new Map(all.map((t) => [t.id, t])), [all]);
  const kids = useMemo(() => { const m = new Map<string, Task[]>(); for (const t of all) if (t.parentId) m.set(t.parentId, [...(m.get(t.parentId) ?? []), t]); return m; }, [all]);
  const matches = useCallback((t: Task) => {
    const s = q.trim().toLowerCase();
    return (!s || t.title.toLowerCase().includes(s) || t.description.toLowerCase().includes(s) || t.pendingWith.some((w) => w.name.toLowerCase().includes(s))) &&
      (!fType || t.type === fType) && (!fPriority || t.priority === fPriority) && (!fStatus || t.status === fStatus) && (!fWho || t.pendingWith.some((w) => w.empNo === fWho));
  }, [q, fType, fPriority, fStatus, fWho]);
  const flat = useMemo(() => all.filter(matches), [all, matches]);
  const roots = useMemo(() => all.filter((t) => !t.parentId && (matches(t) || (kids.get(t.id) ?? []).some(matches))), [all, kids, matches]);
  const filtering = !!(q || fType || fPriority || fStatus || fWho);

  const fail = (e: unknown) => { notify.error(e instanceof Error ? e.message : "Could not save."); void load(); };
  /** Changes show at once; the server is told in the background, and the page reloads if it refuses. */
  const patch = async (id: string, body: Record<string, unknown>) => {
    setP((cur) => cur && { ...cur, data: cur.data.map((t) => (t.id === id ? ({ ...t, ...body, ...("pendingWithNames" in body ? {} : {}) } as Task) : t)) });
    try { await request(`/mgmt-tasks/${id}`, { method: "PUT", body: JSON.stringify(body) }); if ("pendingWith" in body || "type" in body) await load(); } catch (e) { fail(e); }
  };
  const create = async (parentId: string | null, title: string, dueAt: string = inDays(7)) => {
    try { await request("/mgmt-tasks", { method: "POST", body: JSON.stringify({ title, parentId, dueAt }) }); if (parentId) setExpandedRows((x) => ({ ...(x === true ? {} : x), [parentId]: true })); await load(); } catch (e) { fail(e); }
  };
  const remove = async (t: Task) => {
    const n = (kids.get(t.id) ?? []).length;
    if (!(await askConfirm(n ? `Delete "${t.title}" and its ${n} subtask${n > 1 ? "s" : ""}?` : `Delete "${t.title}"?`))) return;
    try { await request(`/mgmt-tasks/${t.id}`, { method: "DELETE" }); setOpenId(null); await load(); } catch (e) { fail(e); }
  };
  const overdue = (t: Task) => t.status !== "DONE" && !!t.dueAt && new Date(t.dueAt).getTime() < Date.now();
  const canEdit = !!p?.canCreate;

  const phone = useIsMobile();
  const statusOptions = STATUS.map((x) => { const I = STATUS_ICON[x.v] ?? Circle; return { value: x.v as string, label: x.l as string, color: x.c as string, icon: <I className="h-3.5 w-3.5" strokeWidth={2.5} /> }; });
  const priorityOptions = PRIORITY.map(([v, l]) => ({ value: v as string, label: l as string, color: pcolor(v), icon: <Flag className="h-3.5 w-3.5" fill="currentColor" /> }));
  const statusCircle = (t: Task) => {
    const m = meta(t.status), Icon = STATUS_ICON[t.status] ?? Circle;
    return (
      <ChoiceMenu label={`Status: ${m.l}`} value={t.status} options={statusOptions} onPick={(v) => void patch(t.id, { status: v })} className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-white" style={{ background: m.c }}>
        <Icon className="h-2.5 w-2.5" strokeWidth={3} />
      </ChoiceMenu>
    );
  };
  const statusSelect = (t: Task) => (
    <ChoiceMenu label="Status" value={t.status} options={statusOptions} onPick={(v) => void patch(t.id, { status: v })} className="flex h-7 w-28 items-center justify-between gap-1 rounded-md px-2 text-left text-[11px] font-semibold uppercase tracking-wide" style={tint(meta(t.status).c)}>
      <span className="truncate text-left">{meta(t.status).l}</span><Chev />
    </ChoiceMenu>
  );

  const [editing, setEditing] = useState("");
  const [expandedRows, setExpandedRows] = useState<ExpandedState>({});
  const tree = useMemo(() => grouped(roots, by).map((t) => ({ ...t, subRows: (kids.get(t.id) ?? []).filter((c) => !filtering || matches(c) || matches(t)) })), [roots, by, kids, filtering, matches]);
  type TNode = Task & { subRows?: Task[] };
  const quiet = "h-8 border-0 bg-transparent px-1 text-caption shadow-none";

  const notesButton = (t: Task) => (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Notes" onClick={(e) => e.stopPropagation()} className="inline-flex h-8 items-center gap-1 text-caption text-muted-foreground hover:text-primary"><MessageSquare className="h-4 w-4" />{t.notes}</button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] max-w-[calc(100vw-2rem)] rounded-lg p-2 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="mb-1 truncate px-1 text-caption font-medium text-foreground">{t.title}</div>
        <NoteChat taskId={t.id} onSaved={() => void load()} />
      </PopoverContent>
    </Popover>
  );

  const phoneCard = (t: Task) => (
              <div key={t.id} onClick={() => setOpenId(t.id)} className="flex items-start gap-3 rounded-card border border-border bg-card p-3 shadow-sm active:bg-muted/50">
                <span onClick={(e) => e.stopPropagation()} className="mt-0.5 flex">{statusCircle(t)}</span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className={`text-body font-medium leading-snug ${t.status === "DONE" ? "text-muted-foreground line-through" : "text-foreground"}`}>{t.title}</div>
                  {t.parentId && <div className="truncate text-caption text-muted-foreground">Subtask of {byId.get(t.parentId)?.title ?? "a task"}</div>}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption">
                    <span className="uppercase tracking-wide font-medium" style={{ color: pcolor(t.priority) }}>{PRIORITY.find((x) => x[0] === t.priority)?.[1]}</span>
                    <span className={dueTone(t) || "text-muted-foreground"}>{when(t.dueAt)}</span>
                    <span className="text-muted-foreground">{t.type}</span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  {t.pendingWith.length ? <span className="flex -space-x-1.5">{t.pendingWith.slice(0, 3).map((w) => <Avatar key={w.empNo} name={w.name} />)}</span> : <span className="text-caption text-muted-foreground">None tagged</span>}
                  <span onClick={(e) => e.stopPropagation()}>{notesButton(t)}</span>
                </div>
              </div>
  );

  const columns: ColumnDef<TNode, any>[] = [
    { id: "task", header: "Task", cell: ({ row }) => {
      const t = row.original, depth = row.depth, n = t.subRows?.length ?? 0;
      return (
        <div className="flex items-center gap-1" style={{ paddingLeft: depth * 22 }}>
          {depth === 0 ? (
            <button type="button" aria-label={row.getIsExpanded() ? "Hide subtasks" : "Show subtasks"} onClick={(e) => { e.stopPropagation(); row.toggleExpanded(); }} className="flex h-6 w-5 shrink-0 items-center justify-center text-slate-600 dark:text-slate-300">
              <Caret open={row.getIsExpanded()} />
            </button>
          ) : <span className="ml-1.5 mr-1 h-3 w-3 shrink-0 rounded-bl-md border-b border-l border-border" />}
          <span onClick={(e) => e.stopPropagation()} className="mr-1.5 flex">{statusCircle(t)}</span>
          {editing === t.id ? (
            <input autoFocus defaultValue={t.title} onClick={(e) => e.stopPropagation()} onBlur={(e) => { const v = e.target.value.trim(); setEditing(""); if (v && v !== t.title) void patch(t.id, { title: v }); }} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setEditing(""); }} className="h-8 w-full rounded border border-primary bg-card px-1.5 text-body focus:outline-none" />
          ) : (
            <span onDoubleClick={(e) => { if (canEdit) { e.stopPropagation(); setEditing(t.id); } }} title={t.title} className={`line-clamp-2 break-words text-body ${depth === 0 ? "font-medium" : ""} ${t.status === "DONE" ? "text-muted-foreground line-through" : "text-foreground"}`}>
              {t.title}
              {depth === 0 && n > 0 && <span className="ml-1.5 inline-block rounded-full bg-muted px-1.5 align-middle text-[11px] font-normal text-muted-foreground" title="Subtasks done">{(t.subRows ?? []).filter((c) => c.status === "DONE").length}/{n}</span>}
            </span>
          )}
        </div>
      );
    } },
    { id: "type", header: "Type", cell: ({ row: { original: t } }) => <Combobox value={t.type} onChange={(v) => v && v !== t.type && void patch(t.id, { type: v })} options={p?.types.map((x) => x.name) ?? []} allowCreate disabled={!canEdit} className={`${quiet} w-32`} searchPlaceholder="Search, or type a new type" /> },
    { id: "priority", header: "Priority", cell: ({ row: { original: t } }) => (
      <ChoiceMenu label="Priority" value={t.priority} options={priorityOptions} disabled={!canEdit} onPick={(v) => void patch(t.id, { priority: v })} className="flex h-7 w-24 items-center justify-between gap-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: pcolor(t.priority) }}>
        <span>{PRIORITY.find((x) => x[0] === t.priority)?.[1]}</span><Chev />
      </ChoiceMenu>
    ) },
    { id: "due", header: "Due date", cell: ({ row: { original: t } }) => <DatePicker value={dateOnly(t.dueAt)} onChange={(v) => v && void patch(t.id, { dueAt: withDate(v, t.dueAt) })} disabled={!canEdit} clearable={false} className={`${quiet} w-32 ${dueTone(t)}`} placeholder="Pick a date" /> },
    { id: "who", header: "Pending with", cell: ({ row: { original: t } }) => <PeoplePicker chosen={t.pendingWith} people={p?.people ?? []} disabled={!canEdit} onChange={(ids) => void patch(t.id, { pendingWith: ids })} /> },
    { id: "status", header: "Status", cell: ({ row: { original: t } }) => statusSelect(t) },
    { id: "notes", header: "Notes", cell: ({ row: { original: t } }) => notesButton(t) },
    { id: "del", header: "", cell: ({ row: { original: t } }) => canEdit ? <button type="button" aria-label="Delete" title="Delete" onClick={(e) => { e.stopPropagation(); void remove(t); }} className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-crit-soft hover:text-crit"><Trash2 className="h-4 w-4" /></button> : null },
  ];
  const table = useReactTable({ data: tree, columns, state: { expanded: expandedRows }, onExpandedChange: setExpandedRows, getSubRows: (r) => (r as TNode).subRows as TNode[] | undefined, getRowId: (r) => r.id, getCoreRowModel: getCoreRowModel(), getExpandedRowModel: getExpandedRowModel() });

  const rowsOut = table.getRowModel().rows;
  const skipOpen = (e: React.MouseEvent) => !!(e.target as HTMLElement).closest("input,select,button,[role=combobox],[role=dialog]");

  // Calendar: a month grid, each day listing the tasks due on it.
  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1), start = new Date(first); start.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [month]);
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const byDay = useMemo(() => { const m = new Map<string, Task[]>(); for (const t of flat) if (t.dueAt) { const k = key(new Date(t.dueAt)); m.set(k, [...(m.get(k) ?? []), t]); } return m; }, [flat]);

  const Card = ({ t }: { t: Task }) => {
    const n = (kids.get(t.id) ?? []).length, done = (kids.get(t.id) ?? []).filter((c) => c.status === "DONE").length;
    return (
      <div draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", t.id); e.dataTransfer.effectAllowed = "move"; }} onClick={() => setOpenId(t.id)}
        className="group h-36 cursor-grab overflow-hidden rounded-card border border-border bg-card shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md active:cursor-grabbing">
        <div className="h-1" style={{ background: pcolor(t.priority) }} />
        <div className="flex h-[calc(100%-4px)] flex-col justify-between p-2.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="truncate text-muted-foreground">{t.type}</span>
              <span className="font-medium uppercase tracking-wide" style={{ color: pcolor(t.priority) }}>{PRIORITY.find((x) => x[0] === t.priority)?.[1]}</span>
            </div>
            <div className="line-clamp-2 text-caption font-medium leading-snug text-foreground" title={t.title}>{t.title}</div>
            <div className="truncate text-[11px] text-muted-foreground">{t.parentId ? `Subtask of ${byId.get(t.parentId)?.title ?? "a task"}` : n > 0 ? `${done} of ${n} subtasks done` : "No subtasks"}</div>
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className={`rounded px-1.5 py-0.5 ${overdue(t) ? "bg-crit-soft font-medium text-crit" : "bg-muted text-muted-foreground"}`}>{when(t.dueAt)}</span>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-muted-foreground"><MessageSquare className="h-3 w-3" />{t.notes}</span>
              {t.pendingWith.length ? <span className="flex -space-x-1.5">{t.pendingWith.slice(0, 3).map((w) => <Avatar key={w.empNo} name={w.name} />)}</span> : <span className="text-muted-foreground">None tagged</span>}
            </div>
          </div>
        </div>
      </div>
    );
  };
  const [dragOver, setDragOver] = useState("");
  const [quick, setQuick] = useState<Record<string, string>>({});

  const open = openId ? byId.get(openId) ?? null : null;

  return (
    <PageContainer title="Tasks">
      <div className="space-y-3">
        {error && <div className="rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-field bg-muted p-0.5" role="group" aria-label="View">
            {([["list", List, "List"], ["board", Columns3, "Board"], ["calendar", CalendarDays, "Calendar"]] as const).map(([v, Icon, l]) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`flex h-8 items-center gap-1.5 rounded-[calc(var(--radius)-4px)] px-3 text-caption font-medium transition-colors ${view === v ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground"}`}><Icon className="h-4 w-4" />{l}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { l: "Total", n: all.filter((t) => !t.parentId).length, c: "#475569" },
              ...STATUS.filter((x) => x.v !== "TODO").map((x) => ({ l: x.l, n: all.filter((t) => t.status === x.v).length, c: x.c })),
              { l: "Overdue", n: all.filter(overdue).length, c: "#dc2626" },
            ].map((k) => (
              <div key={k.l} className="flex items-center gap-2 rounded-field border border-border bg-card px-3 py-1">
                <span className="text-section font-bold tabular" style={{ color: k.c }}>{k.n}</span><span className="text-caption text-muted-foreground">{k.l}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input className="h-8 max-w-60 text-caption" placeholder="Search tasks or people" value={q} onChange={(e) => setQ(e.target.value)} />
          {canEdit && <select aria-label="Type" className={sel} value={fType} onChange={(e) => setFType(e.target.value)}><option value="">All types</option>{p?.types.map((t) => <option key={t.name}>{t.name}</option>)}</select>}
          <select aria-label="Priority" className={sel} value={fPriority} onChange={(e) => setFPriority(e.target.value)}><option value="">All priorities</option>{PRIORITY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select aria-label="Status" className={sel} value={fStatus} onChange={(e) => setFStatus(e.target.value)}><option value="">All statuses</option>{STATUS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}</select>
          {canEdit && !!p?.people.length && <select aria-label="Pending with" className={sel} value={fWho} onChange={(e) => setFWho(e.target.value)}><option value="">Anyone</option>{p.people.map((x) => <option key={x.empNo} value={x.empNo}>{x.name}</option>)}</select>}
          {view === "list" && (
            <label className="ml-auto flex items-center gap-2 text-caption text-muted-foreground max-md:w-full">
              View by
              <select aria-label="View by" className={`${sel} max-md:flex-1`} value={by} onChange={(e) => chooseBy(e.target.value)}>{GROUPS.filter(([v]) => canEdit || (v !== "type" && v !== "person")).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
          )}
        </div>

        {view === "list" && phone && (
          <div className="space-y-2">
            {!p && !error && <div className="py-6 text-center text-muted-foreground">Loading...</div>}
            {flat.length === 0 && p && <div className="rounded-card border border-dashed border-border py-8 text-center text-caption text-muted-foreground">Nothing tagged to you yet.</div>}
            {grouped(flat, by).map((t, i, list) => {
              const g = by === "none" ? null : groupOf(t, by);
              const first = g && (i === 0 || groupOf(list[i - 1], by).label !== g.label);
              return (
                <Fragment key={t.id}>
                  {first && <div className="flex items-center gap-2 px-1 pt-2 text-caption font-semibold text-foreground"><Dot c={g.color} />{g.label}<span className="font-normal text-muted-foreground">{list.filter((x) => groupOf(x, by).label === g.label).length}</span></div>}
                  {phoneCard(t)}
                </Fragment>
              );
            })}
          </div>
        )}
        {view === "list" && !phone && (
          <div className="overflow-x-auto rounded-card border border-border bg-card shadow-sm">
            <table className="w-full min-w-[1050px] text-left">
              <thead className="sticky top-0 z-10 bg-muted text-caption font-medium uppercase tracking-wide text-muted-foreground">
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>{hg.headers.map((h) => <th key={h.id} className={`px-3 py-2 ${h.column.id === "task" ? "w-[28rem] min-w-[22rem]" : ""}`}>{flexRender(h.column.columnDef.header, h.getContext())}</th>)}</tr>
                ))}
              </thead>
              <tbody>
                {!p && !error && <tr><td colSpan={8} className="py-6 text-center text-muted-foreground">Loading...</td></tr>}
                {rowsOut.map((row, i) => {
                  const next = rowsOut[i + 1];
                  const closesGroup = canEdit && row.getIsExpanded && (row.depth === 0 ? row.getIsExpanded() && !row.subRows.length : (!next || next.depth === 0));
                  const parent = row.depth === 0 ? row.original : byId.get(row.original.parentId ?? "") ?? null;
                  const g = by === "none" || row.depth ? null : groupOf(row.original, by);
                  const prevRoot = g ? rowsOut.slice(0, i).reverse().find((r) => r.depth === 0) : undefined;
                  const heading = g && (!prevRoot || groupOf(prevRoot.original, by).label !== g.label);
                  return (
                    <Fragment key={row.id}>
                      {heading && <tr className="border-t border-border bg-muted/60"><td colSpan={8} className="px-3 py-1.5"><span className="inline-flex items-center gap-2 text-caption font-semibold text-foreground"><Dot c={g.color} />{g.label}<span className="font-normal text-muted-foreground">{rowsOut.filter((r) => r.depth === 0 && groupOf(r.original, by).label === g.label).length}</span></span></td></tr>}
                      <tr onClick={(e) => { if (!skipOpen(e)) setOpenId(row.original.id); }} className={`cursor-pointer border-t border-border align-middle transition-colors hover:bg-primary/[0.04] ${row.depth ? "bg-muted/20" : ""}`}>
                        {row.getVisibleCells().map((c) => <td key={c.id} className="px-3 py-1.5">{(c.column.columnDef.cell as (ctx: unknown) => React.ReactNode)(c.getContext())}</td>)}
                      </tr>
                      {closesGroup && parent && <AddRow indent={52} label="+ Add subtask" onAdd={(v) => void create(parent.id, v, parent.dueAt ?? inDays(7))} />}
                    </Fragment>
                  );
                })}
                {canEdit && <AddRow indent={32} label="+ Add task" onAdd={(v) => void create(null, v)} />}
              </tbody>
            </table>
          </div>
        )}

        {view === "board" && phone && (
          <div className="space-y-2">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {STATUS.map((x) => (
                <button key={x.v} type="button" aria-pressed={phoneStatus === x.v} onClick={() => setPhoneStatus(x.v)} className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-caption font-medium" style={phoneStatus === x.v ? { background: x.c, color: "#fff" } : tint(x.c)}>
                  {x.l}<span>{flat.filter((t) => t.status === x.v).length}</span>
                </button>
              ))}
            </div>
            {flat.filter((t) => t.status === phoneStatus).map((t) => phoneCard(t))}
            {!flat.some((t) => t.status === phoneStatus) && <div className="rounded-card border border-dashed border-border py-8 text-center text-caption text-muted-foreground">No task is {meta(phoneStatus).l.toLowerCase()}.</div>}
            <p className="text-center text-caption text-muted-foreground">Tap the round icon on a task to move it.</p>
          </div>
        )}
        {view === "calendar" && phone && (
          <div className="space-y-2">
            <div className="rounded-card border border-border bg-card p-2">
              <div className="flex items-center justify-between px-1 pb-2">
                <Button variant="ghost" size="sm" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</Button>
                <span className="text-body font-semibold">{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</span>
                <Button variant="ghost" size="sm" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</Button>
              </div>
              <div className="grid grid-cols-7 text-center text-[11px] text-muted-foreground">{["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <div key={i} className="py-1">{d}</div>)}</div>
              <div className="grid grid-cols-7">
                {cells.map((d) => {
                  const items = byDay.get(key(d)) ?? [], on = key(d) === key(day);
                  return (
                    <button key={key(d)} type="button" onClick={() => setDay(d)} className={`flex h-11 flex-col items-center justify-center rounded-md text-caption ${on ? "bg-primary text-primary-foreground" : d.getMonth() !== month.getMonth() ? "text-muted-foreground/50" : key(d) === key(new Date()) ? "font-bold text-primary" : "text-foreground"}`}>
                      {d.getDate()}
                      <span className="flex h-1.5 gap-0.5">{items.slice(0, 3).map((t) => <span key={t.id} className="h-1.5 w-1.5 rounded-full" style={{ background: on ? "#fff" : meta(t.status).c }} />)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="px-1 text-caption font-semibold text-foreground">{day.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</div>
            {(byDay.get(key(day)) ?? []).map((t) => phoneCard(t))}
            {!byDay.get(key(day)) && <div className="rounded-card border border-dashed border-border py-6 text-center text-caption text-muted-foreground">Nothing due this day.</div>}
          </div>
        )}
        {view === "board" && !phone && (
          <div className="flex gap-3 overflow-x-auto pb-2">
            {STATUS.map((c) => {
              const list = flat.filter((t) => t.status === c.v);
              return (
                <div key={c.v} onDragOver={(e) => { e.preventDefault(); setDragOver(c.v); }} onDragLeave={() => setDragOver("")}
                  onDrop={(e) => { setDragOver(""); const t = byId.get(e.dataTransfer.getData("text/plain")); if (t && t.status !== c.v) void patch(t.id, { status: c.v }); }}
                  className={`flex min-h-64 w-64 min-w-[16rem] flex-1 shrink-0 flex-col rounded-card border bg-muted/40 transition-colors ${dragOver === c.v ? "border-primary bg-primary/5" : "border-transparent"}`}>
                  <div className="flex items-center justify-between rounded-t-card border-b-2 bg-card px-3 py-2" style={{ borderColor: c.c }}>
                    <span className="flex items-center gap-2 text-section font-bold text-foreground"><Dot c={c.c} />{c.l}</span>
                    <span className="rounded-full bg-muted px-2 text-caption font-semibold text-muted-foreground">{list.length}</span>
                  </div>
                  <div className="flex-1 space-y-2 p-2">
                    {list.map((t) => <Card key={t.id} t={t} />)}
                    {!list.length && <div className="rounded-card border border-dashed border-border py-6 text-center text-caption text-muted-foreground">Drop a task here</div>}
                  </div>
                  {canEdit && <input value={quick[c.v] ?? ""} onChange={(e) => setQuick({ ...quick, [c.v]: e.target.value })} placeholder="+ Add a task" className="m-2 mt-0 h-8 rounded border border-transparent bg-transparent px-2 text-caption placeholder:text-muted-foreground hover:border-border focus:border-primary focus:bg-card focus:outline-none"
                    onKeyDown={(e) => { const v = (quick[c.v] ?? "").trim(); if (e.key === "Enter" && v) { setQuick({ ...quick, [c.v]: "" }); void request("/mgmt-tasks", { method: "POST", body: JSON.stringify({ title: v, status: c.v, dueAt: inDays(7) }) }).then(load).catch(fail); } }} />}
                </div>
              );
            })}
          </div>
        )}

        {view === "calendar" && !phone && (
          <div className="overflow-hidden rounded-card border border-border bg-card shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3">
              <div className="text-section font-bold text-foreground">{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</div>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="sm" className="h-8" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>Previous</Button>
                <Button variant="outline" size="sm" className="h-8" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Today</Button>
                <Button variant="outline" size="sm" className="h-8" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>Next</Button>
              </div>
            </div>
            <div className="grid grid-cols-7 border-b border-border bg-muted text-center text-caption font-semibold uppercase tracking-wide text-muted-foreground">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="py-1.5">{d}</div>)}</div>
            <div className="grid grid-cols-7">
              {cells.map((d, i) => {
                const items = byDay.get(key(d)) ?? [], today = key(d) === key(new Date());
                return (
                  <div key={key(d)} className={`min-h-28 border-border p-1.5 ${i % 7 ? "border-l" : ""} ${i >= 7 ? "border-t" : ""} ${d.getMonth() !== month.getMonth() ? "bg-muted/40" : ""}`}>
                    <div className="mb-1 flex justify-end"><span className={`flex h-6 w-6 items-center justify-center rounded-full text-caption ${today ? "bg-primary font-bold text-primary-foreground" : "text-muted-foreground"}`}>{d.getDate()}</span></div>
                    <div className="space-y-0.5">
                      {items.slice(0, 3).map((t) => (
                        <button key={t.id} type="button" onClick={() => setOpenId(t.id)} title={`${t.title} (${meta(t.status).l})`} className="flex w-full items-center gap-1.5 truncate rounded px-1.5 py-0.5 text-left text-caption font-medium hover:brightness-95" style={{ background: meta(t.status).c + "1f", color: meta(t.status).c }}>
                          <Dot c={meta(t.status).c} /><span className={`truncate ${t.status === "DONE" ? "line-through" : ""}`}>{t.title}</span>
                        </button>
                      ))}
                      {items.length > 3 && <div className="px-1 text-caption text-muted-foreground">+{items.length - 3} more</div>}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-4 border-t border-border bg-muted/40 px-3 py-2 text-caption text-muted-foreground">{STATUS.map((x) => <span key={x.v} className="inline-flex items-center gap-1.5"><Dot c={x.c} />{x.l}</span>)}</div>
          </div>
        )}
      </div>

      <TaskPanel onNote={() => void load()} task={open} sub={open ? kids.get(open.id) ?? [] : []} people={p?.people ?? []} types={p?.types.map((t) => t.name) ?? []} canEdit={canEdit}
        onClose={() => { setOpenId(null); void load(); }} onPatch={patch} onRemove={remove} onAddSub={(title) => open && create(open.id, title)} onOpen={setOpenId} />
    </PageContainer>
  );
}

/** One task, opened on the right: every field, the status, its subtasks and its notes thread. */
function TaskPanel({ task, sub, people, types, canEdit, onClose, onPatch, onRemove, onAddSub, onOpen, onNote }: {
  task: Task | null; onNote: () => void; sub: Task[]; people: { empNo: string; name: string }[]; types: string[]; canEdit: boolean; onClose: () => void;
  onPatch: (id: string, body: Record<string, unknown>) => Promise<void>; onRemove: (t: Task) => Promise<void>; onAddSub: (title: string) => void; onOpen: (id: string) => void;
}) {
  const [f, setF] = useState({ title: "", description: "", remindAt: "", remindEvery: "NONE" });
  const [subText, setSubText] = useState("");
  const id = task?.id;
  useEffect(() => {
    if (!task) return;
    setF({ title: task.title, description: task.description, remindAt: toLocal(task.remindAt), remindEvery: task.remindEvery });
    setSubText("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return (
    <ResizableDrawer open={!!task} onClose={onClose} title={task?.title} subtitle={task?.parentId ? "Subtask" : "Task"}>
      {task && (
        <div className="space-y-4 p-4">
          <div className="flex flex-wrap gap-1.5">
            {STATUS.map((s) => (
              <button key={s.v} type="button" onClick={() => void onPatch(task.id, { status: s.v })} className={`rounded-full border px-3 py-1 text-caption font-semibold ${task.status === s.v ? "text-white" : "bg-card text-foreground opacity-70 hover:opacity-100"}`} style={task.status === s.v ? colored(s.c) : { borderColor: s.c }}>{s.l}</button>
            ))}
          </div>
          <div className="space-y-1"><Label>Title</Label><Input className="h-9" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} disabled={!canEdit} /></div>
          <div className="space-y-1"><Label>Details</Label><Textarea rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} disabled={!canEdit} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Type</Label><Combobox value={task.type} onChange={(v) => v && void onPatch(task.id, { type: v })} options={types} allowCreate disabled={!canEdit} className="h-9" searchPlaceholder="Search, or type a new type" /></div>
            <div className="space-y-1"><Label>Priority</Label><select className={`${sel} h-9 w-full`} value={task.priority} disabled={!canEdit} onChange={(e) => void onPatch(task.id, { priority: e.target.value })}>{PRIORITY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
            <div className="space-y-1"><Label>Due</Label><DateTimePicker value={toLocal(task.dueAt)} onChange={(v) => v && void onPatch(task.id, { dueAt: toIso(v) })} disabled={!canEdit} clearable={false} className="h-9" placeholder="Pick a date" /></div>
            <div className="space-y-1"><Label>Pending with</Label>
              <Combobox disabled={!canEdit} value="" onChange={(name) => { const x = people.find((y) => y.name === name); if (x && !task.pendingWith.some((w) => w.empNo === x.empNo)) void onPatch(task.id, { pendingWith: [...task.pendingWith.map((w) => w.empNo), x.empNo] }); }} options={people.map((x) => x.name)} placeholder="Tag someone" className="h-9" searchPlaceholder="Search people" />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">{task.pendingWith.map((w) => <button key={w.empNo} type="button" disabled={!canEdit} onClick={() => void onPatch(task.id, { pendingWith: task.pendingWith.filter((x) => x.empNo !== w.empNo).map((x) => x.empNo) })} className="rounded-full bg-primary/10 px-2.5 py-0.5 text-caption font-medium text-primary">{w.name} ×</button>)}</div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Remind me</Label><DateTimePicker value={f.remindAt} onChange={(v) => setF({ ...f, remindAt: v ?? "" })} disabled={!canEdit} className="h-9" placeholder="No reminder" /></div>
            <div className="space-y-1"><Label>Repeat</Label><select className={`${sel} h-9 w-full`} value={f.remindEvery} disabled={!canEdit} onChange={(e) => setF({ ...f, remindEvery: e.target.value })}>{["NONE", "DAILY", "WEEKLY", "MONTHLY"].map((v) => <option key={v} value={v}>{v === "NONE" ? "Does not repeat" : v.charAt(0) + v.slice(1).toLowerCase()}</option>)}</select></div>
          </div>
          {canEdit && <div className="flex items-center justify-between">
            <Button variant="ghost" className="text-crit" onClick={() => void onRemove(task)}><Trash2 className="mr-1 h-4 w-4" />Delete</Button>
            <Button onClick={() => void onPatch(task.id, { title: f.title.trim() || task.title, description: f.description, remindAt: toIso(f.remindAt), remindEvery: f.remindEvery }).then(() => notify.success("Saved."))}>Save changes</Button>
          </div>}

          {!task.parentId && (
            <div className="space-y-2 border-t border-border pt-3">
              <div className="text-section font-bold text-foreground">Subtasks ({sub.length})</div>
              {sub.map((c) => <button key={c.id} type="button" onClick={() => onOpen(c.id)} className="flex w-full items-center justify-between rounded-field border border-border px-3 py-1.5 text-left text-body hover:bg-muted"><span className={c.status === "DONE" ? "line-through text-muted-foreground" : ""}>{c.title}</span><span className="rounded-full px-2 py-0.5 text-caption font-semibold text-white" style={{ background: meta(c.status).c }}>{meta(c.status).l}</span></button>)}
              {canEdit && <Input className="h-8 text-caption" placeholder="+ Add subtask, then press Enter" value={subText} onChange={(e) => setSubText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && subText.trim()) { onAddSub(subText.trim()); setSubText(""); } }} />}
            </div>
          )}

          <div className="space-y-2 border-t border-border pt-3">
            <div className="text-section font-bold text-foreground">Notes</div>
            <NoteChat key={task.id} taskId={task.id} onSaved={onNote} />
          </div>
        </div>
      )}
    </ResizableDrawer>
  );
}

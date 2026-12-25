import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Plus, Search, Send } from "lucide-react";
import { Button } from "../ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";
import { getCurrentUser } from "../../utils/auth";

/** The small controls of the Tasks board. They live outside the board so typing and open menus survive its redraws. */

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase()).join("");
export const Avatar = ({ name }: { name: string }) => <span title={name} className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-medium text-primary ring-2 ring-card">{initials(name)}</span>;

export interface MenuOption { value: string; label: string; color: string; icon?: ReactNode }

/** A dropdown of coloured choices; the caller draws the trigger. */
export function ChoiceMenu({ value, options, onPick, disabled, label, className, style, children }: {
  value: string; options: MenuOption[]; onPick: (v: string) => void; disabled?: boolean; label: string; className: string; style?: React.CSSProperties; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={label} title={label} disabled={disabled} className={className} style={style}>{children}</button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={4} className="w-40 rounded-lg p-1 shadow-lg">
        {options.map((o) => (
          <button key={o.value} type="button" onClick={() => { setOpen(false); if (o.value !== value) onPick(o.value); }} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-caption text-foreground hover:bg-primary/[0.07]">
            <span className="flex h-4 w-4 shrink-0 items-center justify-center" style={{ color: o.color }}>{o.icon ?? <span className="h-2 w-2 rounded-full" style={{ background: o.color }} />}</span>
            <span className="flex-1">{o.label}</span>
            {o.value === value && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/** Who a task is pending with: faces in the cell, a searchable list with ticks in the dropdown. */
export function PeoplePicker({ chosen, people, onChange, disabled }: {
  chosen: { empNo: string; name: string }[]; people: { empNo: string; name: string }[]; onChange: (ids: string[]) => void; disabled?: boolean;
}) {
  const [q, setQ] = useState("");
  const ids = chosen.map((c) => c.empNo);
  const list = people.filter((x) => x.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Number(ids.includes(b.empNo)) - Number(ids.includes(a.empNo)));
  return (
    <Popover onOpenChange={(o) => { if (!o) setQ(""); }}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Pending with" disabled={disabled} className="flex h-8 min-w-12 items-center">
          {chosen.length
            ? <span className="flex -space-x-1.5">{chosen.slice(0, 4).map((w) => <Avatar key={w.empNo} name={w.name} />)}{chosen.length > 4 && <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-muted text-[10px] text-muted-foreground ring-2 ring-card">+{chosen.length - 4}</span>}</span>
            : <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-border text-muted-foreground"><Plus className="h-3.5 w-3.5" /></span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={4} className="w-64 overflow-hidden rounded-lg p-0 shadow-lg">
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="h-3.5 w-3.5 text-muted-foreground" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" className="h-9 w-full bg-transparent text-caption outline-none" />
        </div>
        <div className="max-h-64 overflow-y-auto p-1">
          {list.map((x) => {
            const on = ids.includes(x.empNo);
            return (
              <button key={x.empNo} type="button" onClick={() => onChange(on ? ids.filter((i) => i !== x.empNo) : [...ids, x.empNo])} className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-caption hover:bg-primary/[0.07] ${on ? "bg-primary/[0.05]" : ""}`}>
                <Avatar name={x.name} /><span className="flex-1 truncate">{x.name}</span>
                <span className={`flex h-4 w-4 items-center justify-center rounded border ${on ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{on && <Check className="h-3 w-3" />}</span>
              </button>
            );
          })}
          {!list.length && <div className="px-2 py-4 text-center text-caption text-muted-foreground">Nobody found.</div>}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface Note { id: string; author: string; authorName: string; body: string; createdAt: string }

/** A task's notes as a small chat. What is being typed is kept as a draft until it is saved. */
export function NoteChat({ taskId, onSaved }: { taskId: string; onSaved: () => void }) {
  const me = getCurrentUser()?.employee_id ?? "";
  const key = `task-note-draft:${me}:${taskId}`;
  const read = () => { try { return localStorage.getItem(key) ?? ""; } catch { return ""; } };
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [text, setText] = useState(read);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  const load = useCallback(() => request<{ data: Note[] }>(`/mgmt-tasks/${taskId}/notes`).then((r) => setNotes(r.data)), [taskId]);
  useEffect(() => {
    setNotes(null); setText(read());
    load().catch(() => notify.error("Could not load the notes."));
    const t = window.setInterval(() => { load().catch(() => {}); }, 15_000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [notes?.length]);

  const type = (v: string) => {
    setText(v);
    try { if (v) localStorage.setItem(key, v); else localStorage.removeItem(key); } catch { /* private mode */ }
  };
  const save = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      const r = await request<{ data: Note[] }>(`/mgmt-tasks/${taskId}/notes`, { method: "POST", body: JSON.stringify({ body: text }) });
      setNotes(r.data); type(""); onSaved();
    } catch (e) { notify.error(e instanceof Error ? e.message : "Could not save the note."); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col">
      <div className="h-80 space-y-2 overflow-y-auto overscroll-contain rounded-md bg-muted/40 p-2">
        {!notes && <p className="py-6 text-center text-caption text-muted-foreground">Loading...</p>}
        {notes && !notes.length && <p className="py-6 text-center text-caption text-muted-foreground">No notes yet. Write the first one below.</p>}
        {notes?.map((n) => {
          const mine = n.author === me;
          return (
            <div key={n.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
              <div className={`max-w-[85%] rounded-lg px-3 py-1.5 ${mine ? "bg-primary/10" : "border border-border bg-card"}`}>
                {!mine && <div className="text-[11px] font-medium text-primary">{n.authorName}</div>}
                <p className="whitespace-pre-wrap break-words text-caption text-foreground">{n.body}</p>
              </div>
              <span className="px-1 text-[10px] text-muted-foreground">{new Date(n.createdAt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <textarea rows={3} value={text} onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void save(); }} placeholder="Write a note"
        className="mt-2 w-full resize-none rounded-md border border-input bg-card px-2.5 py-1.5 text-caption outline-none focus:border-primary" />
      <div className="mt-1 flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">{text ? "Draft saved" : ""}</span>
        <Button size="sm" onClick={() => void save()} disabled={!text.trim() || busy}><Send className="mr-1 h-3.5 w-3.5" />Save</Button>
      </div>
    </div>
  );
}

/** A solid little arrow for opening subtasks. */
export const Caret = ({ open }: { open: boolean }) => open
  ? <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5"><path d="M5 8h14l-7 9z" /></svg>
  : <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5"><path d="M8 5l9 7-9 7z" /></svg>;

export const Chev = () => <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />;

export function AddRow({ indent, label, onAdd }: { indent: number; label: string; onAdd: (title: string) => void }) {
  const [text, setText] = useState("");
  return (
    <tr className="border-t border-border/60">
      <td className="px-3 py-1" style={{ paddingLeft: indent }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={label}
          onKeyDown={(e) => { if (e.key === "Enter" && text.trim()) { const v = text.trim(); setText(""); onAdd(v); } }}
          className="h-7 w-full rounded border border-transparent bg-transparent px-1.5 text-caption text-foreground outline-none placeholder:text-muted-foreground hover:border-border focus:border-primary focus:bg-card" />
      </td>
      <td colSpan={7} />
    </tr>
  );
}

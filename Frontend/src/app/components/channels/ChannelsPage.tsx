import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Hash, Plus, Send, Users, Lock, Paperclip, MessageSquare, X, MoreVertical, ListPlus, BellPlus, Bookmark } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "../ui/dropdown-menu";
import { DatePicker } from "../ui/date-picker";
import { notify } from "../ui/notify";
import { channelsApi, ChannelSummary, ChannelMessage, MentionSpan } from "../../services/channelsApi";
import { tasksApi, Task, DirectoryEmployee } from "../../services/tasksApi";
import { getCurrentUser } from "../../utils/auth";
import { uploadFile } from "../../utils/supabaseStorage";
import { initials } from "../tasks/taskMeta";

const HEAD_ROLES = ["TEAM_LEADER", "SENIOR_MANAGER", "MANAGEMENT", "ADMIN", "HR"];
const POLL_MS = 5000;
const MAX_FILE = 10 * 1024 * 1024;

function dirName(dir: Map<string, string>, empno: string) {
  return dir.get(empno) ?? empno;
}

/** Render a message body, highlighting mention + task spans by their text.
 * `body` is user-authored - it stays a React text node, never
 * dangerouslySetInnerHTML, so a message can't inject markup. */
function MessageBody({ body, mentions, onTask }: { body: string; mentions: MentionSpan[] | null; onTask: (id: string) => void }) {
  if (!mentions?.length) return <span className="whitespace-pre-wrap">{body}</span>;
  const marks: { text: string; kind: "mention" | "task"; id?: string }[] = [];
  for (const m of mentions) {
    if (m.type === "mention" && m.name) marks.push({ text: `@${m.name}`, kind: "mention" });
    if (m.type === "task" && m.title) marks.push({ text: `#${m.title}`, kind: "task", id: m.taskId });
  }
  let parts: (string | { text: string; kind: "mention" | "task"; id?: string })[] = [body];
  for (const mk of marks) {
    parts = parts.flatMap((p) => {
      if (typeof p !== "string" || !p.includes(mk.text)) return [p];
      const seg = p.split(mk.text);
      const out: typeof parts = [];
      seg.forEach((s, i) => { out.push(s); if (i < seg.length - 1) out.push(mk); });
      return out;
    });
  }
  return (
    <span className="whitespace-pre-wrap">
      {parts.map((p, i) =>
        typeof p === "string" ? p : p.kind === "mention" ? (
          <span key={i} className="text-primary bg-primary/10 rounded px-1">{p.text}</span>
        ) : (
          <button key={i} onClick={() => p.id && onTask(p.id)} className="text-primary bg-primary/10 rounded px-1 hover:underline">{p.text}</button>
        ),
      )}
    </span>
  );
}

export default function ChannelsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const me = getCurrentUser();
  const canCreate = HEAD_ROLES.includes(me?.role ?? "");

  const [channels, setChannels] = useState<ChannelSummary[]>([]);
  const [dir, setDir] = useState<DirectoryEmployee[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [activeId, setActiveId] = useState<string | null>(params.get("c"));
  const [messages, setMessages] = useState<ChannelMessage[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [dmQuery, setDmQuery] = useState("");

  const dirMap = useMemo(() => new Map(dir.map((d) => [d.EMPNO, d.name])), [dir]);
  const active = channels.find((c) => c.id === activeId) ?? null;

  const loadChannels = useCallback(() => {
    channelsApi.list().then((r) => r.success && setChannels(r.channels)).catch(() => {});
  }, []);

  const selectChannel = useCallback((id: string) => {
    setActiveId(id);
    setMessages([]);
    channelsApi.messages(id).then((r) => r.success && setMessages(r.messages)).catch(() => {});
    channelsApi.markRead(id).then(loadChannels).catch(() => {});
    setParams((prev) => { const n = new URLSearchParams(prev); n.set("c", id); return n; }, { replace: true });
  }, [loadChannels, setParams]);

  useEffect(() => {
    let alive = true;
    channelsApi.list().then((r) => { if (alive && r.success) setChannels(r.channels); }).catch(() => {});
    tasksApi.directory().then((r) => { if (alive) setDir(r.employees); }).catch(() => { if (alive) setDir([]); });
    tasksApi.list({}).then((r) => { if (alive) setTasks(r.tasks); }).catch(() => { if (alive) setTasks([]); });
    if (activeId) {
      channelsApi.messages(activeId).then((r) => { if (alive && r.success) setMessages(r.messages); }).catch(() => {});
      channelsApi.markRead(activeId).catch(() => {});
    }
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A "text=" / "about=" deep link seeds the composer draft (read by <Composer>
  // as initialText). Once a channel is open the composer has captured it, so
  // strip the param - a refresh should not re-inject it and it should not
  // linger in the URL. While no channel is open the composer is unmounted, so
  // keep the param until the user picks one.
  useEffect(() => {
    if (!activeId) return;
    if (!params.get("text") && !params.get("about")) return;
    const next = new URLSearchParams(params);
    next.delete("text");
    next.delete("about");
    setParams(next, { replace: true });
  }, [activeId, params, setParams]);

  // poll channel list + active messages
  useEffect(() => {
    let alive = true;
    let busy = false;
    const t = setInterval(() => {
      if (document.hidden || busy) return;
      loadChannels();
      if (!activeId) return;
      busy = true;
      channelsApi.messages(activeId).then((r) => alive && r.success && setMessages(r.messages)).catch(() => {}).finally(() => { busy = false; });
    }, POLL_MS);
    return () => { alive = false; clearInterval(t); };
  }, [activeId, loadChannels]);

  const openTask = (id: string) => navigate(`/tasks?task=${id}`);
  const [reminderFor, setReminderFor] = useState<ChannelMessage | null>(null);

  const myId = me?.employee_id ?? "";
  const chanLabel = active?.kind === "channel" ? `#${active.name}` : "a DM";

  const addAsTask = async (m: ChannelMessage) => {
    try {
      await tasksApi.create({
        title: (m.body || "Message").slice(0, 120),
        description: `From ${chanLabel} - ${dirName(dirMap, m.authorEmpno)}`,
        assigneeIds: myId ? [myId] : [],
      });
      notify.success("Added to your tasks.");
    } catch { notify.error("We couldn't add the task just now. Please try again."); }
  };
  const flagForLater = async (m: ChannelMessage) => {
    try {
      await tasksApi.create({
        title: (m.body || "Message").slice(0, 120),
        description: `Flagged from ${chanLabel}`,
        priority: "HIGH",
        tags: ["just-do-it"],
        assigneeIds: myId ? [myId] : [],
      });
      notify.success("Flagged - it's in your Just Do It list.");
    } catch { notify.error("We couldn't flag the message just now. Please try again."); }
  };

  const send = async (text: string, spans: MentionSpan[], files: File[]) => {
    if (!activeId) return;
    const attachments: { fileName: string; url: string; mimeType?: string; sizeBytes?: number }[] = [];
    for (const f of files) {
      if (f.size > MAX_FILE) { notify.error(`${f.name} is over 10 MB`); continue; }
      try {
        const { downloadURL } = await uploadFile(f, "channel-files");
        attachments.push({ fileName: f.name, url: downloadURL, mimeType: f.type, sizeBytes: f.size });
      } catch { notify.error(`Could not upload ${f.name}`); }
    }
    const res = await channelsApi.post(activeId, { body: text, mentions: spans, attachments });
    if (res.success) {
      setMessages((m) => [...m, res.message]);
      loadChannels();
    } else notify.error("Message didn't go through to send.");
  };

  const dmCandidates = dmQuery.trim()
    ? dir.filter((d) => d.EMPNO !== me?.employee_id && (d.name.toLowerCase().includes(dmQuery.toLowerCase()) || d.EMPNO.toLowerCase().includes(dmQuery.toLowerCase()))).slice(0, 6)
    : [];

  const startDm = async (empno: string) => {
    const r = await channelsApi.openDm(empno);
    if (r.success) { setDmQuery(""); loadChannels(); selectChannel(r.channel.id); }
  };

  const named = channels.filter((c) => c.kind === "channel");
  const dms = channels.filter((c) => c.kind === "dm");

  return (
    <div className="h-full flex">
      {/* rail */}
      <div className="w-60 shrink-0 border-r border-border bg-sidebar flex flex-col">
        <div className="px-3 py-3 border-b border-border flex items-center justify-between">
          <span className="text-section text-foreground">Channels</span>
          {canCreate && (
            <button onClick={() => setCreateOpen(true)} title="New channel" className="text-muted-foreground hover:text-primary">
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-2 space-y-4">
          <div>
            <div className="text-overline text-muted-foreground px-2 mb-1">Channels</div>
            {named.length === 0 && <p className="text-caption text-muted-foreground px-2">None yet.</p>}
            {named.map((c) => (
              <button
                key={c.id}
                onClick={() => selectChannel(c.id)}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-field text-caption text-left transition-colors ${
                  activeId === c.id ? "bg-primary/10 text-primary font-medium" : "text-sidebar-foreground hover:bg-sidebar-accent"
                }`}
              >
                <span className="shrink-0" style={{ color: c.color ?? undefined }}>{c.icon ?? <Hash className="w-3.5 h-3.5" />}</span>
                <span className="truncate flex-1">{c.name}</span>
                {c.unread && <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />}
              </button>
            ))}
          </div>
          <div>
            <div className="text-overline text-muted-foreground px-2 mb-1">Direct messages</div>
            <div className="px-1 mb-1 relative">
              <Input value={dmQuery} onChange={(e) => setDmQuery(e.target.value)} placeholder="Message someone" className="h-7 text-caption" />
              {dmCandidates.length > 0 && (
                <div className="absolute z-20 mt-1 left-1 right-1 rounded-card border border-border bg-popover shadow-overlay p-1">
                  {dmCandidates.map((d) => (
                    <button key={d.EMPNO} onClick={() => startDm(d.EMPNO)} className="w-full text-left px-2 py-1 rounded-field hover:bg-muted text-caption">
                      {d.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {dms.map((c) => {
              const other = c.memberIds.find((x) => x !== me?.employee_id) ?? c.memberIds[0];
              return (
                <button
                  key={c.id}
                  onClick={() => selectChannel(c.id)}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-field text-caption text-left transition-colors ${
                    activeId === c.id ? "bg-primary/10 text-primary font-medium" : "text-sidebar-foreground hover:bg-sidebar-accent"
                  }`}
                >
                  <span className="h-5 w-5 rounded-full bg-primary/10 text-primary text-overline flex items-center justify-center shrink-0">
                    {initials(dirName(dirMap, other))}
                  </span>
                  <span className="truncate flex-1">{dirName(dirMap, other)}</span>
                  {c.unread && <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* conversation */}
      <div className="flex-1 min-w-0 flex flex-col">
        {!active ? (
          <div className="flex-1 grid place-items-center text-muted-foreground">
            <div className="text-center">
              <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-body">Pick a channel or start a direct message.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="px-5 py-3 border-b border-border flex items-center gap-2 shrink-0">
              {active.kind === "channel"
                ? <span style={{ color: active.color ?? undefined }}>{active.icon ?? <Hash className="w-4 h-4" />}</span>
                : <Lock className="w-4 h-4 text-muted-foreground" />}
              <span className="text-section text-foreground">
                {active.kind === "channel" ? active.name : dirName(dirMap, active.memberIds.find((x) => x !== me?.employee_id) ?? "")}
              </span>
              <span className="text-caption text-muted-foreground flex items-center gap-1 ml-2">
                <Users className="w-3.5 h-3.5" /> {active.memberIds.length}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-3">
              {messages.length === 0 && <p className="text-caption text-muted-foreground">No messages yet. Say hello.</p>}
                {messages.map((m) => {
                  const isMe = m.authorEmpno === myId;
                  return (
                  <div key={m.id} className={`flex items-end gap-2.5 group ${isMe ? 'flex-row-reverse' : 'flex-row'} mb-4`}>
                    <span className="h-7 w-7 rounded-full bg-primary/20 text-primary text-overline flex items-center justify-center shrink-0 mb-1">
                      {initials(dirName(dirMap, m.authorEmpno))}
                    </span>
                    <div className={`min-w-0 max-w-[70%] flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                      <div className="text-caption text-muted-foreground mb-1">
                        {dirName(dirMap, m.authorEmpno)} &bull; {new Date(m.createdAt).toLocaleString("en-GB")}
                        {m.editedAt && <span className="ml-1">(edited)</span>}
                      </div>
                      <div className={`px-4 py-2 rounded-2xl text-body ${isMe ? 'bg-primary text-primary-foreground rounded-br-sm' : 'bg-card border border-border text-card-foreground rounded-bl-sm'}`}>
                        <MessageBody body={m.body} mentions={m.mentions} onTask={openTask} />
                      </div>
                      {m.attachments.map((a) => (
                        <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1.5 text-caption text-primary hover:underline">
                          <Paperclip className="w-3.5 h-3.5" /> {a.fileName}
                        </a>
                      ))}
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground shrink-0 transition-opacity mb-2" title="Message actions">
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align={isMe ? 'end' : 'start'}>
                        <DropdownMenuItem onClick={() => addAsTask(m)}><ListPlus className="w-3.5 h-3.5" /> Add as a task</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setReminderFor(m)}><BellPlus className="w-3.5 h-3.5" /> Set a reminder</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => flagForLater(m)}><Bookmark className="w-3.5 h-3.5" /> Flag for later</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                )})}
            </div>

            <Composer key={active.id} dir={dir} tasks={tasks} onSend={send} initialText={params.get("text") ?? (params.get("about") ? `Regarding ${params.get("about")}:\n` : "")} />
          </>
        )}
      </div>

      <CreateChannelDialog open={createOpen} onOpenChange={setCreateOpen} dir={dir} onCreated={(id) => { loadChannels(); selectChannel(id); }} />
      <ReminderDialog message={reminderFor} channelLabel={chanLabel} myId={myId} onClose={() => setReminderFor(null)} />
    </div>
  );
}

function ReminderDialog({
  message, channelLabel, myId, onClose,
}: {
  message: ChannelMessage | null;
  channelLabel: string;
  myId: string;
  onClose: () => void;
}) {
  const [date, setDate] = useState<string | null>(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!message || !date) return;
    setBusy(true);
    try {
      await tasksApi.create({
        title: `Reminder: ${(note || message.body || "message").slice(0, 110)}`,
        description: `From ${channelLabel}`,
        dueDate: date,
        priority: "HIGH",
        tags: ["reminder"],
        assigneeIds: myId ? [myId] : [],
      });
      notify.success(`Reminder set for ${new Date(date).toLocaleDateString("en-GB")}.`);
      setNote("");
      onClose();
    } catch { notify.error("We couldn't set the reminder just now. Please try again."); }
    finally { setBusy(false); }
  };

  return (
    <Dialog open={!!message} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Set a reminder</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <p className="text-caption text-muted-foreground line-clamp-2">{message?.body}</p>
          <div className="space-y-1">
            <Label className="text-caption">Remind me on</Label>
            <DatePicker value={date} onChange={(v) => setDate(v ?? null)} className="w-full" />
          </div>
          <div className="space-y-1">
            <Label className="text-caption">Note (optional)</Label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What is this about?" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={save} disabled={busy || !date}>Set reminder</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── composer with @ and / autocomplete ───────────────────────────────────── */

function Composer({
  dir, tasks, onSend, initialText = "",
}: {
  dir: DirectoryEmployee[];
  tasks: Task[];
  onSend: (text: string, spans: MentionSpan[], files: File[]) => Promise<void>;
  initialText?: string;
}) {
  const [text, setText] = useState(initialText);
  const [spans, setSpans] = useState<MentionSpan[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<{ kind: "@" | "/"; q: string } | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // A "Mention in chat" deep link can land while this channel is already open,
  // in which case the component is not remounted and useState(initialText)
  // above never re-runs. Sync the incoming draft here. Fires only on a deep-link
  // navigation, not on typing, so it is not a cascading-render path.
  useEffect(() => {
    if (!initialText) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setText(initialText);
    ref.current?.focus();
  }, [initialText]);

  const onChange = (v: string) => {
    setText(v);
    const upto = v.slice(0, ref.current?.selectionStart ?? v.length);
    const mAt = /(^|\s)@([\w.-]*)$/.exec(upto);
    const mSlash = /(^|\s)\/([\w.\- ]*)$/.exec(upto);
    if (mAt) setMenu({ kind: "@", q: mAt[2] });
    else if (mSlash) setMenu({ kind: "/", q: mSlash[2] });
    else setMenu(null);
  };

  const people = menu?.kind === "@"
    ? dir.filter((d) => d.name.toLowerCase().includes(menu.q.toLowerCase())).slice(0, 6)
    : [];
  const taskHits = menu?.kind === "/"
    ? tasks.filter((t) => t.title.toLowerCase().includes(menu.q.toLowerCase())).slice(0, 6)
    : [];

  const pick = (label: string, span: MentionSpan) => {
    const re = menu?.kind === "@" ? /(^|\s)@[\w.-]*$/ : /(^|\s)\/[\w.\- ]*$/;
    setText((t) => t.replace(re, (_m, pre) => `${pre}${label} `));
    setSpans((s) => [...s, span]);
    setMenu(null);
    ref.current?.focus();
  };

  const submit = async () => {
    if (!text.trim() && files.length === 0) return;
    setBusy(true);
    try {
      await onSend(text.trim(), spans, files);
      setText(""); setSpans([]); setFiles([]);
    } finally { setBusy(false); }
  };

  return (
    <div className="border-t border-border p-3 shrink-0 relative">
      {menu && (people.length > 0 || taskHits.length > 0) && (
        <div className="absolute bottom-full left-3 mb-1 w-72 rounded-card border border-border bg-popover shadow-overlay p-1 z-30">
          {people.map((d) => (
            <button key={d.EMPNO} onClick={() => pick(`@${d.name}`, { type: "mention", empno: d.EMPNO, name: d.name })}
              className="w-full text-left px-2 py-1.5 rounded-field hover:bg-muted text-caption">
              @{d.name}
            </button>
          ))}
          {taskHits.map((t) => (
            <button key={t.id} onClick={() => pick(`#${t.title}`, { type: "task", taskId: t.id, title: t.title })}
              className="w-full text-left px-2 py-1.5 rounded-field hover:bg-muted text-caption truncate">
              # {t.title}
            </button>
          ))}
        </div>
      )}
      {files.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {files.map((f, i) => (
            <span key={i} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-caption">
              {f.name}
              <button onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-crit"><X className="w-3 h-3" /></button>
            </span>
          ))}
        </div>
      )}
      <div className="glow-field relative isolate flex items-center bg-input-background border border-border rounded-full pl-2 pr-2 py-1 shadow-sm transition-colors focus-within:border-primary/50">
        <button onClick={() => fileRef.current?.click()} className="relative p-2 rounded-full text-muted-foreground hover:bg-muted hover:text-foreground shrink-0" title="Attach a file">
          <Plus className="w-4 h-4" />
        </button>
        <input ref={fileRef} type="file" multiple hidden onChange={(e) => { setFiles((x) => [...x, ...Array.from(e.target.files ?? [])]); e.target.value = ""; }} />
        <textarea
          ref={ref}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !menu) { e.preventDefault(); submit(); } }}
          rows={1}
          placeholder="Message.  @ to mention, / to link a task"
          className="flex-1 resize-none bg-transparent border-none outline-none focus:ring-0 px-2 py-1.5 text-body overflow-hidden h-[36px]"
        />
        <button onClick={submit} disabled={busy || (!text.trim() && files.length === 0)} className="p-2 rounded-full text-primary hover:bg-primary/10 shrink-0 disabled:opacity-50 disabled:hover:bg-transparent">
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

/* ── create channel ───────────────────────────────────────────────────────── */

const CHANNEL_COLORS = ["#010073", "#1b7f5c", "#9a6b00", "#b4232a", "#3b6ef5", "#a855f7"];
const CHANNEL_ICONS = ["#", "📣", "🛠", "💰", "📐", "🚧", "✅"];

function CreateChannelDialog({
  open, onOpenChange, dir, onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  dir: DirectoryEmployee[];
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(CHANNEL_COLORS[0]);
  const [icon, setIcon] = useState(CHANNEL_ICONS[0]);
  const [members, setMembers] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!name.trim()) { notify.error("Please add channel name."); return; }
    setBusy(true);
    try {
      const res = await channelsApi.create({
        name: name.trim(), description: description.trim() || undefined,
        color, icon: icon === "#" ? undefined : icon, memberEmpnos: members,
      });
      if (res.success) {
        onCreated(res.channel.id);
        setName(""); setDescription(""); setMembers([]); setQ("");
        onOpenChange(false);
      } else notify.error("We couldn't create the channel just now. Please try again.");
    } catch { notify.error("Could not reach the server."); }
    finally { setBusy(false); }
  };

  const hits = q.trim() ? dir.filter((d) => !members.includes(d.EMPNO) && d.name.toLowerCase().includes(q.toLowerCase())).slice(0, 6) : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>New channel</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. mechanical-team" />
          </div>
          <div className="space-y-1">
            <Label>Description</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this channel for?" />
          </div>
          <div className="flex gap-4">
            <div className="space-y-1">
              <Label className="text-caption">Colour</Label>
              <div className="flex gap-1.5">
                {CHANNEL_COLORS.map((c) => (
                  <button key={c} onClick={() => setColor(c)} style={{ background: c }}
                    className={`w-6 h-6 rounded-full ${color === c ? "ring-2 ring-offset-2 ring-foreground" : ""}`} />
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Icon</Label>
              <div className="flex gap-1">
                {CHANNEL_ICONS.map((ic) => (
                  <button key={ic} onClick={() => setIcon(ic)}
                    className={`w-7 h-7 rounded-field text-body ${icon === ic ? "bg-primary/10 ring-1 ring-primary" : "hover:bg-muted"}`}>{ic}</button>
                ))}
              </div>
            </div>
          </div>
          <div className="space-y-1">
            <Label>Members</Label>
            <div className="flex flex-wrap gap-1.5 mb-1">
              {members.map((e) => (
                <span key={e} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-caption">
                  {dir.find((d) => d.EMPNO === e)?.name ?? e}
                  <button onClick={() => setMembers((m) => m.filter((x) => x !== e))} className="text-muted-foreground hover:text-crit"><X className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
            <div className="relative">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add people" />
              {hits.length > 0 && (
                <div className="absolute z-20 mt-1 left-0 right-0 rounded-card border border-border bg-popover shadow-overlay p-1">
                  {hits.map((d) => (
                    <button key={d.EMPNO} onClick={() => { setMembers((m) => [...m, d.EMPNO]); setQ(""); }}
                      className="w-full text-left px-2 py-1 rounded-field hover:bg-muted text-caption">{d.name}</button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>Create channel</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

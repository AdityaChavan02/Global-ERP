import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { ArrowDown, Camera, ImagePlus, Send, Users, X } from "lucide-react";
import { getCurrentUser, canChat, getUserInitials } from "../../utils/auth";
import { request, refreshOnce, API_BASE } from "../../services/apiClient";
import { ENGINEERING_CLUSTER_LOGO } from "../../lib/docTemplates/companyLogos";
import { notify } from "../ui/notify";
import Loader from "../ui/loader";

/** The one room for managers and senior management: mine on the right, everyone else's on the left. */

type Person = { empno: string; name: string; title: string; photo: string | null };
type Message = { id: string; author: string; body: string; mentions?: string[]; tags?: { empno: string; text: string }[]; createdAt: string; images: { id: string; name: string }[] };

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
const dayKey = (iso: string) => new Date(iso).toDateString();
const dayLabel = (iso: string) => {
  const d = new Date(iso), today = new Date(), yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
};
const POLL_MS = 4_000;
const GROUP_MS = 5 * 60_000; // messages from one person this close together share a name and photo
const TINTS = ["bg-blue-100 text-blue-800", "bg-emerald-100 text-emerald-800", "bg-amber-100 text-amber-800", "bg-rose-100 text-rose-800", "bg-violet-100 text-violet-800", "bg-cyan-100 text-cyan-800"];
const tint = (id: string) => TINTS[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];
/** The word being typed at the cursor: what a name suggestion would replace. */
const WORD = /(?:^|\s)(@?[\p{L}\p{M}]{1,30}|@)$/u;

async function post(form: FormData) {
  const send = () => fetch(`${API_BASE}/team-chat/messages`, { method: "POST", body: form, credentials: "same-origin" });
  let res = await send();
  if (res.status === 401 && (await refreshOnce())) res = await send();
  if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.message ?? `Could not send (${res.status}).`);
}

function Avatar({ id, person, name, size = "h-9 w-9 text-caption" }: { id: string; person?: Person; name: string; size?: string }) {
  return person?.photo
    ? <img src={person.photo} alt="" title={name} className={`${size} shrink-0 rounded-full object-cover`} />
    : <span translate="no" title={name} className={`${size} flex shrink-0 items-center justify-center rounded-full font-bold ${tint(id)}`}>{getUserInitials(name)}</span>;
}

/** The message with each mentioned name shown as @Name, underlined in blue. */
function Body({ text, tags }: { text: string; tags?: { text: string }[] }) {
  const parts: (string | { name: string })[] = [text];
  for (const tag of tags ?? []) {
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (typeof part !== "string") continue;
      const at = part.indexOf(tag.text);
      if (at < 0) continue;
      parts.splice(i, 1, part.slice(0, at).replace(/@$/, ""), { name: tag.text }, part.slice(at + tag.text.length));
      break;
    }
  }
  return (
    <div translate="no" className="whitespace-pre-wrap break-words leading-relaxed">
      {parts.map((p, i) => (typeof p === "string" ? p : <span key={i} className="font-semibold text-blue-600 underline underline-offset-2 dark:text-blue-400">@{p.name}</span>))}
    </div>
  );
}

export default function TeamChat() {
  if (!canChat(getCurrentUser())) {
    return <div className="p-8 text-center text-body text-muted-foreground">You do not have access to this page.</div>;
  }
  return <Chat />;
}

function Chat() {
  const me = getCurrentUser()?.employee_id ?? "";
  const [params, setParams] = useSearchParams();
  const [people, setPeople] = useState<Person[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [caret, setCaret] = useState(0);
  const [pick, setPick] = useState(-1); // highlighted suggestion, only once arrows are used
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [away, setAway] = useState(false); // scrolled up, reading older messages
  const [showPeople, setShowPeople] = useState(false);
  const stamp = useRef<number | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const by = useMemo(() => new Map(people.map((p) => [p.empno, p])), [people]);
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews]);

  const load = useCallback(async () => {
    const m = await request<{ messages: Message[]; more: boolean }>(`/team-chat/messages`);
    setMessages(m.messages);
    setMore(m.more);
    void request(`/team-chat/read`, { method: "POST" }).catch(() => undefined);
  }, []);

  useEffect(() => {
    request<{ people: Person[] }>(`/team-chat/people`).then((r) => setPeople(r.people)).catch(() => undefined);
  }, []);
  useEffect(() => {
    load().catch((e) => notify.error(e instanceof Error ? e.message : "Could not open the chat.")).finally(() => setLoading(false));
  }, [load]);
  // Ask only whether anything changed; fetch when it did.
  useEffect(() => {
    const check = async () => {
      if (document.hidden) return;
      try {
        const r = await request<{ stamp: number }>(`/team-chat/stamp`);
        if (stamp.current !== null && r.stamp !== stamp.current) await load();
        stamp.current = r.stamp;
      } catch { /* try again next time */ }
    };
    void check();
    const t = window.setInterval(check, POLL_MS);
    return () => window.clearInterval(t);
  }, [load]);

  // "Reply in chat" from a notice: start the message with the person who handles it and what it is about.
  useEffect(() => {
    const to = params.get("to");
    const about = params.get("about");
    if (!people.length || (!to && !about)) return;
    const name = to && to !== me ? by.get(to)?.name : undefined;
    const draft = `${name ? `${name}, ` : ""}${about ? `about "${about}": ` : ""}`;
    setText(draft);
    setCaret(draft.length);
    setParams({}, { replace: true });
    requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(draft.length, draft.length); });
  }, [params, people, by, me, setParams]);

  const toBottom = () => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; };
  const last = messages[messages.length - 1];
  // Follow new messages unless the person has scrolled up to read; their own always brings them down.
  useEffect(() => { if (!away || last?.author === me) toBottom(); }, [last?.id, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const older = async () => {
    const r = await request<{ messages: Message[]; more: boolean }>(`/team-chat/messages?before=${encodeURIComponent(messages[0].createdAt)}`);
    setMessages((m) => [...r.messages, ...m]);
    setMore(r.more);
  };

  // Names that match the letters being typed, shown just above the box.
  const word = WORD.exec(text.slice(0, caret))?.[1] ?? "";
  const letters = word.replace(/^@/, "").toLowerCase();
  const suggestions = word && word !== dismissed
    ? people.filter((p) => p.empno !== me && (!letters || p.name.toLowerCase().split(/\s+/).some((part) => part.startsWith(letters)))).slice(0, 8)
    : [];
  const choose = (p: Person) => {
    const start = caret - word.length;
    const next = `${text.slice(0, start)}${p.name} ${text.slice(caret)}`;
    const at = start + p.name.length + 1;
    setText(next);
    setCaret(at);
    setPick(-1);
    requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(at, at); });
  };

  const submit = async () => {
    if (sending || (!text.trim() && !files.length)) return;
    setSending(true);
    try {
      const form = new FormData();
      form.set("body", text.trim());
      files.forEach((f) => form.append("images", f));
      await post(form);
      setText(""); setCaret(0); setFiles([]);
      if (box.current) box.current.style.height = "";
      setAway(false);
      await load();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not send.");
    } finally {
      setSending(false);
    }
  };

  const key = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (suggestions.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setPick((i) => (e.key === "ArrowDown" ? (i + 1) % suggestions.length : (i <= 0 ? suggestions.length : i) - 1));
        return;
      }
      if (e.key === "Tab" || (e.key === "Enter" && (pick >= 0 || word.startsWith("@")))) { e.preventDefault(); choose(suggestions[Math.max(0, pick)]); return; }
      if (e.key === "Escape") { setDismissed(word); return; }
    }
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submit(); }
  };

  const add = (list: FileList | null) => list && setFiles((f) => [...f, ...Array.from(list)].slice(0, 4));
  const tool = "flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-muted";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="relative flex flex-nowrap shrink-0 items-center justify-between gap-3 border-b border-border px-3 py-2 md:px-5">
        <div className="min-w-0 flex-1 truncate text-label font-bold text-foreground md:text-section">Management team</div>
        <button type="button" onClick={() => setShowPeople((v) => !v)} aria-expanded={showPeople} className="flex shrink-0 items-center gap-2 rounded-full border border-border py-1 pl-1 pr-3 hover:bg-muted">
          <span className="flex -space-x-2">
            {people.slice(0, 4).map((p) => <span key={p.empno} className="rounded-full ring-2 ring-card"><Avatar id={p.empno} person={p} name={p.name} size="h-7 w-7 text-caption" /></span>)}
          </span>
          <span className="flex items-center gap-1 text-caption font-semibold text-foreground"><Users className="h-3.5 w-3.5" aria-hidden />{people.length}</span>
        </button>
        {showPeople && (
          <div className="absolute right-2 top-full z-20 mt-1 max-h-[60vh] w-72 max-w-[calc(100%-1rem)] overflow-y-auto rounded-card border border-border bg-card py-1 shadow-overlay">
            {people.map((p) => (
              <div key={p.empno} className="flex items-center gap-2.5 px-3 py-2">
                <Avatar id={p.empno} person={p} name={p.name} size="h-8 w-8 text-caption" />
                <span className="min-w-0" translate="no"><span className="block truncate text-label font-semibold text-foreground">{p.name}{p.empno === me ? " (you)" : ""}</span><span className="block truncate text-caption text-muted-foreground">{p.title}</span></span>
              </div>
            ))}
          </div>
        )}
      </header>

      <div className="relative min-h-0 flex-1" onClick={() => setShowPeople(false)}>
        {/* The company's mark, very faint and still while the messages move over it. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-center bg-no-repeat opacity-[0.06] grayscale dark:invert" style={{ backgroundImage: `url(${ENGINEERING_CLUSTER_LOGO})`, backgroundSize: "min(70%, 360px)" }} />
        <div ref={scroller} onScroll={(e) => { const el = e.currentTarget; setAway(el.scrollHeight - el.scrollTop - el.clientHeight > 120); }} className="relative h-full overflow-y-auto overflow-x-hidden px-3 py-3 md:px-5">
          {loading ? <Loader /> : (
            <div className="flex min-h-full flex-col justify-end">
              {more && <div className="py-2 text-center"><button type="button" className="rounded-full bg-muted px-3 py-1 text-caption font-semibold text-muted-foreground hover:text-foreground" onClick={older}>Earlier messages</button></div>}
              {messages.length === 0 && <div className="py-16 text-center text-muted-foreground">Say hello. Type a name to mention someone.</div>}
              {messages.map((m, i) => {
                const mine = m.author === me;
                const p = by.get(m.author);
                const name = p?.name ?? m.author;
                const prev = messages[i - 1];
                const next = messages[i + 1];
                const newDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
                const first = newDay || prev.author !== m.author || +new Date(m.createdAt) - +new Date(prev.createdAt) > GROUP_MS;
                const lastOfGroup = !next || next.author !== m.author || dayKey(next.createdAt) !== dayKey(m.createdAt) || +new Date(next.createdAt) - +new Date(m.createdAt) > GROUP_MS;
                return (
                  <div key={m.id}>
                    {newDay && (
                      <div className="my-3 flex justify-center">
                        <span className="rounded-full border border-border bg-card px-3 py-0.5 text-caption font-semibold text-muted-foreground">{dayLabel(m.createdAt)}</span>
                      </div>
                    )}
                    <div className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""} ${first ? "mt-3" : "mt-0.5"}`}>
                      <div className="w-8 shrink-0">{lastOfGroup && <Avatar id={m.author} person={p} name={name} size="h-8 w-8 text-caption" />}</div>
                      <div className={`flex min-w-0 max-w-[78%] flex-col md:max-w-[60%] ${mine ? "items-end" : "items-start"}`}>
                        {first && (
                          <div className="mb-1 flex max-w-full items-baseline gap-2 px-1 text-caption">
                            <span translate="no" className="truncate font-bold text-foreground">{mine ? "You" : name}</span>
                            <span className="shrink-0 text-muted-foreground">{time(m.createdAt)}</span>
                          </div>
                        )}
                        <div title={time(m.createdAt)} className={`min-w-0 max-w-full rounded-2xl border px-3.5 py-2 text-body text-foreground shadow-sm ${mine ? "border-primary/15 bg-[color-mix(in_srgb,var(--primary)_10%,var(--card))]" : "border-border bg-card"} ${lastOfGroup ? (mine ? "rounded-br-md" : "rounded-bl-md") : ""} ${m.mentions?.includes(me) ? "!border-warn" : ""}`}>
                          {m.body && <Body text={m.body} tags={m.tags} />}
                          {m.images.length > 0 && (
                            <div className={`mt-1.5 grid gap-1.5 ${m.images.length > 1 ? "grid-cols-2" : ""}`}>
                              {m.images.map((img) => (
                                <a key={img.id} href={`${API_BASE}/team-chat/files/${img.id}`} target="_blank" rel="noreferrer">
                                  <img src={`${API_BASE}/team-chat/files/${img.id}`} alt="Shared" loading="lazy" onLoad={() => { if (!away) toBottom(); }} className="max-h-72 w-full rounded-xl object-cover" />
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {away && (
          <button type="button" aria-label="Go to the newest message" onClick={() => { setAway(false); toBottom(); }} className="absolute bottom-3 right-4 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-primary shadow-overlay">
            <ArrowDown className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="relative shrink-0 border-t border-border px-2 py-2 md:px-5">
        {suggestions.length > 0 && (
          <div role="listbox" aria-label="People" className="absolute inset-x-2 bottom-full z-20 mb-1 max-h-64 overflow-y-auto rounded-card border border-border bg-card py-1 shadow-overlay md:left-5 md:right-auto md:w-80">
            {suggestions.map((p, i) => (
              <button
                type="button"
                role="option"
                aria-selected={i === pick}
                key={p.empno}
                // Keep the keyboard open and the cursor where it is.
                onPointerDown={(e) => { e.preventDefault(); choose(p); }}
                className={`flex w-full items-center gap-2.5 px-3 py-2 text-left ${i === pick ? "bg-primary/10" : "hover:bg-muted"}`}
              >
                <Avatar id={p.empno} person={p} name={p.name} size="h-8 w-8 text-caption" />
                <span className="min-w-0" translate="no"><span className="block truncate text-label font-semibold text-foreground">{p.name}</span><span className="block truncate text-caption text-muted-foreground">{p.title}</span></span>
              </button>
            ))}
          </div>
        )}
        {files.length > 0 && (
          <div className="flex flex-wrap gap-2 px-1 pb-2">
            {files.map((f, i) => (
              <span key={`${f.name}${i}`} className="relative">
                <img src={previews[i]} alt={f.name} className="h-16 w-16 rounded-lg object-cover" />
                <button type="button" aria-label="Remove picture" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-foreground text-background"><X className="h-3 w-3" /></button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-end gap-1">
          <label className={tool} title="Take a picture">
            <Camera className="h-5 w-5" />
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          </label>
          <label className={tool} title="Add pictures">
            <ImagePlus className="h-5 w-5" />
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          </label>
          <textarea
            ref={box}
            value={text}
            onChange={(e) => { setText(e.target.value); setCaret(e.target.selectionStart); setPick(-1); setDismissed(null); e.target.style.height = "auto"; e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`; }}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
            onKeyDown={key}
            rows={1}
            maxLength={4000}
            placeholder="Message"
            aria-label="Message"
            className="min-h-10 min-w-0 flex-1 resize-none rounded-3xl border border-border bg-input-background px-4 py-2 text-body outline-none focus:border-primary"
          />
          <button type="button" aria-label="Send" onClick={() => void submit()} disabled={sending || (!text.trim() && !files.length)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-35"><Send className="h-4 w-4" /></button>
        </div>
      </div>
    </div>
  );
}

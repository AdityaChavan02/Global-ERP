import { useCallback, useEffect, useRef, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { notify } from "../ui/notify";
import Loader from "../ui/loader";
import { hrmsApi, type DsiPost } from "../../services/hrmsApi";
import { Hint } from "../ui/hint";
import { Combobox } from "../ui/combobox";
import { GridTable } from "../ui/grid-table";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { useIsMobile } from "../ui/use-mobile";
import type { ColumnDef } from "@tanstack/react-table";

const EMPTY = { category: "", title: "", problem: "", improvement: "", beforeImages: [] as string[], afterImages: [] as string[] };

/** Shrinks a picture so it stays light: longest side 900 px, JPEG. */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 900 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That picture could not be read.")); };
    img.src = url;
  });
}

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** One or two pictures side by side; the next empty square adds one. */
function Pickers({ label, value, onChange }: { label: string; value: string[]; onChange: (v: string[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <div className="mb-2 text-section font-bold text-foreground">{label}</div>
      <div className="grid grid-cols-2 gap-2">
        {[0, 1].map((i) => (
          <div key={i} className="relative">
            <button type="button" disabled={i > value.length || busy} onClick={() => ref.current?.click()} className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-field border border-dashed border-border bg-muted/40 text-caption text-muted-foreground disabled:opacity-50">
              {value[i] ? <img src={value[i]} alt={`${label} ${i + 1}`} className="h-full w-full object-cover" /> : busy && i === value.length ? "Loading..." : i === 0 ? "Tap to add a picture" : "Add a second picture"}
            </button>
            {value[i] && <button type="button" aria-label="Remove picture" onClick={() => onChange(value.filter((_, k) => k !== i))} className="absolute right-1 top-1 rounded-full bg-background/90 px-2 text-body shadow">x</button>}
          </div>
        ))}
      </div>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = "";
        if (!f || value.length >= 2) return;
        setBusy(true);
        try { onChange([...value, await shrink(f)]); } catch (err) { notify.error(err instanceof Error ? err.message : "That picture could not be read."); } finally { setBusy(false); }
      }} />
    </div>
  );
}

function Card({ p, onEdit }: { p: DsiPost; onEdit: (p: DsiPost) => void }) {
  const mins = Math.max(0, Math.round((new Date(p.editableUntil).getTime() - Date.now()) / 60000));
  return (
    <article className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-2xl font-bold leading-tight text-foreground">{p.title}</h3>
          <div className="mt-1 text-section font-bold text-muted-foreground">{p.name} · {when(p.createdAt)}{p.editedAt ? " · edited" : ""}</div>
          {p.category && <span className="mt-1 inline-block rounded-full bg-primary/10 px-2.5 py-0.5 text-caption font-semibold text-primary">{p.category}</span>}
        </div>
        {p.canEdit && <Button size="sm" variant="outline" onClick={() => onEdit(p)}>Edit ({mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`} left)</Button>}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {([["Before", p.beforeImages, p.problem], ["After", p.afterImages, p.improvement]] as const).map(([label, imgs, text]) => (
          <div key={label}>
            <div className="mb-2 text-section font-bold text-foreground">{label}</div>
            <div className="grid grid-cols-2 gap-2">
              {imgs.map((src, i) => <img key={i} src={src} alt={`${label} ${i + 1}`} loading="lazy" className={`aspect-square w-full rounded-field object-cover ${imgs.length === 1 ? "col-span-2 aspect-video" : ""}`} />)}
            </div>
            <p className="mt-2 whitespace-pre-wrap text-body text-foreground">{text}</p>
          </div>
        ))}
      </div>
    </article>
  );
}

export default function DsiHrms() {
  const [posts, setPosts] = useState<DsiPost[] | null>(null);
  const [more, setMore] = useState(true);
  const [tab, setTab] = useState<"all" | "mine" | "people">("all");
  const [canSum, setCanSum] = useState(false);
  const [sum, setSum] = useState<{ empNo: string; name: string; total: number; last90: number; lastAt: string }[]>([]);
  const [f, setF] = useState(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const mobile = useIsMobile();
  const [cats, setCats] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [fCat, setFCat] = useState("");
  const [open, setOpen] = useState<DsiPost | null>(null);

  const load = useCallback(async (append = false, before?: string) => {
    try {
      const r = await hrmsApi.listDsi({ mine: tab === "mine", before, slim: !mobile, limit: mobile ? 12 : 60 });
      setCanSum(!!r.canSeeSummary);
      setCats((r as { categories?: string[] }).categories ?? []);
      setPosts((cur) => (append && cur ? [...cur, ...(r.data ?? [])] : r.data ?? []));
      setMore((r.data ?? []).length >= (mobile ? 12 : 60));
    } catch (e) { setPosts([]); notify.error(e instanceof Error ? e.message : "We couldn't load DSI just now. Please try again."); }
  }, [tab, mobile]);
  useEffect(() => { if (tab !== "people") { setPosts(null); load(); } else hrmsApi.dsiSummary().then((r) => setSum(r.data ?? [])).catch(() => setSum([])); }, [tab, load]);

  async function post() {
    setSaving(true);
    try {
      if (editing) { await hrmsApi.editDsi(editing, f); notify.success("Updated. Everyone has been told."); }
      else { await hrmsApi.postDsi(f); notify.success("Posted. Everyone has been told."); }
      setF(EMPTY); setEditing(null); setAdding(false); setTab("all"); load();
    } catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't save that. Please try again."); }
    finally { setSaving(false); }
  }

  function startEdit(p: DsiPost) {
    setF({ category: p.category ?? "", title: p.title, problem: p.problem, improvement: p.improvement, beforeImages: p.beforeImages, afterImages: p.afterImages });
    setOpen(null); setEditing(p.id); setAdding(true); if (mobile) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const formBlock = (
        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div><Label className="mb-1 block text-section font-bold">Done in</Label><Combobox value={f.category} onChange={(v) => setF({ ...f, category: v })} options={cats} allowCreate placeholder="Choose a department, common area, cultural..." searchPlaceholder="Search, or type your own" className="h-10" /></div>
            <div><Label className="mb-1 block text-section font-bold">Title</Label><Input value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="For example: Tool rack at machine 3" /></div>
            <div className="grid gap-4 md:grid-cols-2">
              <Pickers label="Before" value={f.beforeImages} onChange={(v) => setF({ ...f, beforeImages: v })} />
              <Pickers label="After" value={f.afterImages} onChange={(v) => setF({ ...f, afterImages: v })} />
              <div><Label className="mb-1 block text-section font-bold">What was wrong before</Label><Textarea rows={4} value={f.problem} onChange={(e) => setF({ ...f, problem: e.target.value })} /></div>
              <div><Label className="mb-1 block text-section font-bold">What is better now</Label><Textarea rows={4} value={f.improvement} onChange={(e) => setF({ ...f, improvement: e.target.value })} /></div>
            </div>
            <div className="flex justify-end"><Hint>The date and time are saved when you post, and everyone in the company is told. You can change a post for 2 hours after posting.</Hint></div>
            <Button disabled={saving || !f.category.trim() || !f.title.trim() || !f.problem.trim() || !f.improvement.trim() || !f.beforeImages.length || !f.afterImages.length} onClick={post}>{saving ? "Saving..." : editing ? "Save changes" : "Post"}</Button>
          </div>
  );

  const rows = (posts ?? []).filter((x) => (!fCat || x.category === fCat) && (!q.trim() || `${x.title} ${x.name} ${x.category ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())));
  const columns: ColumnDef<DsiPost, any>[] = [
    { id: "when", header: "Date and time", accessorKey: "createdAt", cell: ({ getValue }) => <span className="whitespace-nowrap">{when(getValue() as string)}</span> },
    { id: "name", header: "Person", accessorKey: "name" },
    { id: "category", header: "Done in", accessorFn: (x) => x.category ?? "-" },
    { id: "title", header: "Improvement", accessorKey: "title", cell: ({ getValue }) => <span className="font-semibold text-foreground">{getValue() as string}</span> },
    { id: "pics", header: "Pictures", accessorKey: "imageCount" },
    { id: "edited", header: "Edited", accessorFn: (x) => (x.editedAt ? "Yes" : "") },
  ];
  const openRow = async (x: DsiPost) => {
    setOpen(x);
    try { const r = await hrmsApi.listDsi({ id: x.id }); if (r.data?.[0]) setOpen(r.data[0]); } catch { /* the summary stays */ }
  };

  const tabs: [typeof tab, string][] = [["all", "Everyone"], ["mine", "Mine"], ...(canSum ? [["people", "Per person"] as [typeof tab, string]] : [])];
  return (
    <PageContainer title="DSI: Daily Small Improvements">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">{tabs.map(([k, l]) => <Button key={k} size="sm" variant={tab === k ? "default" : "outline"} onClick={() => setTab(k)}>{l}</Button>)}</div>
          <Button onClick={() => { if (adding) { setEditing(null); setF(EMPTY); } setAdding((v) => !v); }}>{adding ? "Close" : "Add an improvement"}</Button>
        </div>
        {adding && mobile && formBlock}
        {tab === "people" ? (
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="mb-2 text-caption text-muted-foreground">Improvements posted by each person. Used at approval time.</p>
            <ul className="divide-y divide-border">
              {sum.length === 0 && <li className="py-4 text-center text-muted-foreground">No improvement posted yet.</li>}
              {sum.map((s) => (
                <li key={s.empNo} className="flex items-center justify-between gap-2 py-2 text-body">
                  <span className="min-w-0 truncate text-foreground">{s.name}<span className="block text-caption text-muted-foreground">Last: {when(s.lastAt)}</span></span>
                  <span className="shrink-0 text-right tabular text-foreground">{s.total} in all<span className="block text-caption text-muted-foreground">{s.last90} in 90 days</span></span>
                </li>
              ))}
            </ul>
          </div>
        ) : !mobile ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Input className="max-w-xs" placeholder="Search person, title or place" value={q} onChange={(e) => setQ(e.target.value)} />
              <select aria-label="Done in" className="h-10 rounded-field border border-border bg-card px-2 text-body" value={fCat} onChange={(e) => setFCat(e.target.value)}><option value="">All places</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
            </div>
            <GridTable<DsiPost> data={rows} columns={columns} getRowId={(x) => x.id} loading={posts === null} emptyText="No improvement posted yet." onRowClick={openRow} storageKey="dsi" />
            {more && posts && <div className="text-center"><Button variant="outline" onClick={() => load(true, posts[posts.length - 1].createdAt)}>Show more</Button></div>}
          </>
        ) : posts === null ? <Loader /> : posts.length === 0 ? (
          <p className="py-10 text-center text-body text-muted-foreground">No improvement posted yet. Be the first.</p>
        ) : (
          <>
            {posts.map((p) => <Card key={p.id} p={p} onEdit={startEdit} />)}
            {more && <div className="text-center"><Button variant="outline" onClick={() => load(true, posts[posts.length - 1].createdAt)}>Show more</Button></div>}
          </>
        )}
      </div>
      {!mobile && (
        <ResizableDrawer open={adding} onClose={() => { setAdding(false); setEditing(null); setF(EMPTY); }} title={editing ? "Change your improvement" : "Add an improvement"}>
          <div className="p-4">{formBlock}</div>
        </ResizableDrawer>
      )}
      {!mobile && (
        <ResizableDrawer open={!!open} onClose={() => setOpen(null)} title={open?.title} subtitle={open ? `${open.name} · ${open.category ?? ""}` : undefined}>
          <div className="p-4">{open && <Card p={open} onEdit={startEdit} />}</div>
        </ResizableDrawer>
      )}
    </PageContainer>
  );
}

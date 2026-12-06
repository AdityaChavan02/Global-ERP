import { useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Input } from "../ui/input";
import { request } from "../../services/apiClient";
import { average, ReviewLine, Trend, type WrittenReview } from "./TeamReviews";

interface Row extends WrittenReview { empNo: string; name: string; department: string | null; designation: string | null }

/** Senior management: every review that has been written, a person at a time, each review closed to one line. */
export default function AllReviews() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [search, setSearch] = useState("");
  useEffect(() => { request<{ data: Row[] }>("/performance/all").then((r) => setRows(r.data ?? [])).catch(() => setRows([])); }, []);

  const people = useMemo(() => {
    const by = new Map<string, Row[]>();
    for (const r of rows ?? []) by.set(r.empNo, [...(by.get(r.empNo) ?? []), r]);
    const q = search.trim().toLowerCase();
    return [...by.values()].filter((list) => !q || `${list[0].name} ${list[0].department ?? ""}`.toLowerCase().includes(q));
  }, [rows, search]);

  return (
    <PageContainer title="All Reviews">
      <div className="mx-auto max-w-3xl space-y-3">
        <Input aria-label="Search people" placeholder="Search name or department" value={search} onChange={(e) => setSearch(e.target.value)} />
        {rows === null && <p className="py-8 text-center text-muted-foreground">Loading...</p>}
        {rows && people.length === 0 && <p className="py-8 text-center text-muted-foreground">No reviews yet.</p>}
        {people.map((list) => {
          const latest = list[0];
          return (
            <details key={latest.empNo} className="group rounded-card border border-border bg-card">
              <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold text-foreground">{latest.name}</span>
                  <span className="block truncate text-caption text-muted-foreground">{[latest.designation, latest.department].filter(Boolean).join(" · ")} · {list.length} review{list.length === 1 ? "" : "s"}</span>
                </span>
                <span className="shrink-0 text-body font-semibold tabular-nums">{average(latest).toFixed(1)} <span className="text-caption font-normal text-muted-foreground">/ 5</span></span>
              </summary>
              <div className="space-y-2 border-t border-border p-3"><Trend reviews={list} />{list.map((r) => <ReviewLine key={r.id} r={r} who />)}</div>
            </details>
          );
        })}
      </div>
    </PageContainer>
  );
}

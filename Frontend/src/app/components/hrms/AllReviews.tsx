import { useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { SplitView, PanelHeader, Tiles, Bar, Who } from "./ReviewKit";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { request } from "../../services/apiClient";
import { average, monthName, ReviewLine, Trend, type WrittenReview } from "./TeamReviews";

interface Row extends WrittenReview { empNo: string; name: string; department: string | null; designation: string | null }

/** Senior management: every review that has been written, a person at a time, each review closed to one line. */
export default function AllReviews({ embedded = false }: { embedded?: boolean }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [search, setSearch] = useState("");
  const [dept, setDept] = useState("ALL");
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { request<{ data: Row[] }>("/performance/all").then((r) => setRows(r.data ?? [])).catch(() => setRows([])); }, []);

  const everyone = useMemo(() => {
    const by = new Map<string, Row[]>();
    for (const r of rows ?? []) by.set(r.empNo, [...(by.get(r.empNo) ?? []), r]);
    return [...by.values()];
  }, [rows]);
  const depts = [...new Set(everyone.map((l) => l[0].department).filter(Boolean))].sort() as string[];
  const q = search.trim().toLowerCase();
  const people = everyone.filter((l) => (dept === "ALL" || l[0].department === dept) && (!q || `${l[0].name} ${l[0].department ?? ""} ${l[0].designation ?? ""}`.toLowerCase().includes(q)));
  const picked = everyone.find((l) => l[0].empNo === open) ?? null;
  const overall = (rows ?? []).length ? ((rows ?? []).reduce((t, r) => t + average(r), 0) / (rows ?? []).length).toFixed(1) : "-";

  const body = (
    <SplitView panel={picked ? (
      <div>
        <PanelHeader title={picked[0].name} sub={[picked[0].designation, picked[0].department].filter(Boolean).join(" · ")} onClose={() => setOpen(null)} />
        <div className="space-y-2 p-5"><Trend reviews={picked} />{picked.map((r) => <ReviewLine key={r.id} r={r} who />)}</div>
      </div>
    ) : null}>
      <Tiles items={[{ label: "People reviewed", value: everyone.length }, { label: "Reviews written", value: (rows ?? []).length }, { label: "Average rating", value: overall === "-" ? "-" : `${overall} / 5` }, { label: "Departments", value: depts.length }]} />
      <Bar search={search} onSearch={setSearch} placeholder="Search name, department or designation" onClear={search || dept !== "ALL" ? () => { setSearch(""); setDept("ALL"); } : undefined}
        selects={[{ id: "dept", label: "Department", value: dept, onChange: setDept, options: [{ value: "ALL", label: "All departments" }, ...depts.map((d) => ({ value: d, label: d }))] }]} />
      {rows === null && <p className="py-8 text-center text-muted-foreground">Loading...</p>}
      {rows && people.length === 0 && <p className="rounded-xl border border-dashed border-border py-10 text-center text-muted-foreground">No reviews yet.</p>}
      {people.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Employee</TableHead><TableHead>Department</TableHead><TableHead>Reviews</TableHead><TableHead>Latest</TableHead><TableHead>Latest rating</TableHead><TableHead className="w-8" /></TableRow></TableHeader>
            <TableBody>
              {people.map((list) => {
                const l = list[0];
                return (
                  <TableRow key={l.empNo} onClick={() => setOpen(l.empNo)} className={`cursor-pointer ${open === l.empNo ? "bg-primary/5" : ""}`}>
                    <TableCell><Who name={l.name} sub={l.designation} /></TableCell>
                    <TableCell className="text-body text-foreground">{l.department || "-"}</TableCell>
                    <TableCell className="tabular text-body">{list.length}</TableCell>
                    <TableCell className="text-body text-muted-foreground">{monthName(l.period)}</TableCell>
                    <TableCell className="tabular text-body font-semibold">{average(l).toFixed(1)} <span className="text-caption font-normal text-muted-foreground">/ 5</span></TableCell>
                    <TableCell><ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden /></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </SplitView>
  );
  return embedded ? body : <PageContainer title="All Reviews">{body}</PageContainer>;
}

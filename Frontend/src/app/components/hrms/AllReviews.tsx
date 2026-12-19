import { useEffect, useMemo, useState } from "react";
import { InsightsSection } from "../ui/insights-section";
import { ChevronRight } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { SplitView, PanelHeader, Tiles, Bar, Who } from "./ReviewKit";
import { GridTable } from "../ui/grid-table";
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
      <InsightsSection id="all-reviews"><Tiles items={[{ label: "People reviewed", value: everyone.length }, { label: "Reviews written", value: (rows ?? []).length }, { label: "Average rating", value: overall === "-" ? "-" : `${overall} / 5` }, { label: "Departments", value: depts.length }]} /></InsightsSection>
      <Bar search={search} onSearch={setSearch} placeholder="Search name, department or designation" onClear={search || dept !== "ALL" ? () => { setSearch(""); setDept("ALL"); } : undefined}
        selects={[{ id: "dept", label: "Department", value: dept, onChange: setDept, options: [{ value: "ALL", label: "All departments" }, ...depts.map((d) => ({ value: d, label: d }))] }]} />
      {rows === null && <p className="py-8 text-center text-muted-foreground">Loading...</p>}
      {rows && people.length === 0 && <p className="rounded-xl border border-dashed border-border py-10 text-center text-muted-foreground">No reviews yet.</p>}
      {people.length > 0 && (
        <GridTable<Row[]> data={people} getRowId={(l) => l[0].empNo} onRowClick={(l) => setOpen(l[0].empNo)} storageKey="all-reviews" columns={[
          { id: "emp", header: "Employee", accessorFn: (l) => l[0].name, cell: ({ row }) => <Who name={row.original[0].name} sub={row.original[0].designation} /> },
          { id: "dept", header: "Department", accessorFn: (l) => l[0].department ?? "", cell: ({ getValue }) => <span className="text-body text-foreground">{(getValue() as string) || "-"}</span> },
          { id: "n", header: "Reviews", accessorFn: (l) => l.length, cell: ({ getValue }) => <span className="tabular text-body">{getValue() as number}</span> },
          { id: "latest", header: "Latest", accessorFn: (l) => l[0].period, cell: ({ row }) => <span className="text-body text-muted-foreground">{monthName(row.original[0].period)}</span> },
          { id: "rating", header: "Latest rating", accessorFn: (l) => average(l[0]), cell: ({ row }) => <span className="tabular text-body font-semibold">{average(row.original[0]).toFixed(1)} <span className="text-caption font-normal text-muted-foreground">/ 5</span></span> },
          { id: "go", header: "", enableSorting: false, enableHiding: false, cell: () => <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden /> },
        ]} />
      )}
    </SplitView>
  );
  return embedded ? body : <PageContainer title="All Reviews">{body}</PageContainer>;
}

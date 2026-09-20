import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Search, CheckCircle2, Circle } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { exitApi, ExitCase } from "../../services/exitApi";

const STAGES: { key: keyof ExitCase; label: string; path: string }[] = [
  { key: "checklist", label: "Checklist", path: "checklist" },
  { key: "handover", label: "Handover", path: "handover" },
  { key: "noDues", label: "No Dues", path: "no-dues" },
  { key: "settlement", label: "Settlement", path: "settlement" },
  { key: "exitInterview", label: "Interview", path: "interview" },
];

function isFilled(v: unknown): boolean {
  if (!v || typeof v !== "object") return false;
  return Object.keys(v as Record<string, unknown>).length > 0;
}

function fmt(v: string | null): string {
  if (!v) return "-";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString();
}

export default function ExitOverviewPage() {
  const [cases, setCases] = useState<ExitCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let alive = true;
    void exitApi.list()
      .then((r) => { if (alive) setCases(r.success ? r.data : []); })
      .catch(() => { if (alive) setCases([]); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return cases;
    return cases.filter((c) => c.employeeName.toLowerCase().includes(q) || c.employeeId.toLowerCase().includes(q));
  }, [cases, search]);

  return (
    <PageContainer title="Exit Overview">
      <div className="space-y-4">
        <div className="relative w-72">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or employee number" className="pl-8 h-8 text-caption" />
        </div>

        <div className="bg-card border border-border rounded-card overflow-x-auto">
          <table className="w-full text-caption">
            <thead>
              <tr className="text-overline text-muted-foreground border-b border-border">
                <th className="text-left font-medium px-4 py-2.5">Employee</th>
                <th className="text-left font-medium px-4 py-2.5">Last working day</th>
                <th className="text-left font-medium px-4 py-2.5">Status</th>
                {STAGES.map((s) => <th key={s.key} className="text-center font-medium px-3 py-2.5">{s.label}</th>)}
                <th className="text-left font-medium px-4 py-2.5">Updated</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={8} className="text-center text-muted-foreground py-8">Loading...</td></tr>
              )}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={8} className="text-center text-muted-foreground py-8">No exit cases. Open one from any of the exit forms.</td></tr>
              )}
              {!loading && rows.map((c) => (
                <tr key={c.id} className="border-b border-border last:border-0 hover:bg-muted/40">
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-foreground">{c.employeeName}</div>
                    <div className="text-muted-foreground">{c.employeeId}{c.department ? ` - ${c.department}` : ""}</div>
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground">{fmt(c.lastWorkingDay)}</td>
                  <td className="px-4 py-2.5"><Badge variant="secondary">{c.status}</Badge></td>
                  {STAGES.map((s) => (
                    <td key={s.key} className="px-3 py-2.5 text-center">
                      <Link to={`/hrms/exit/${s.path}`} title={`Open ${s.label}`} className="inline-flex">
                        {isFilled(c[s.key])
                          ? <CheckCircle2 className="w-4 h-4 text-good" />
                          : <Circle className="w-4 h-4 text-muted-foreground/40" />}
                      </Link>
                    </td>
                  ))}
                  <td className="px-4 py-2.5 text-muted-foreground">{new Date(c.updatedAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PageContainer>
  );
}

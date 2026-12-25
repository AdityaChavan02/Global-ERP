import { Fragment, useEffect, useMemo, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Input } from "../ui/input";
import { Tabs, TabsList, TabsTrigger } from "../ui/tabs";
import { request } from "../../services/apiClient";
import GratuityForms, { FORM_CHOICES, type FormKind } from "./GratuityForms";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { Download } from "lucide-react";

interface Row {
  empNo: string; name: string; department: string | null; group: "COMPANY" | "CONTRACTOR"; contractorName: string | null;
  joinedOn: string; years: number; currentBasic: number; ctcAnnual: number; amount: number; stage: "CURRENT" | "UPCOMING" | "LATER";
}
interface Data { rows: Row[]; rules: { companyMin: number; contractorMin: number; daysPerYear: number; weeklyOffs: number } }

const money = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

/** Everyone who has passed the gratuity threshold: company employees after 5 years, contractor employees after 1. They join the list on their own. */
export default function GratuityHrms() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"COMPANY" | "CONTRACTOR">("COMPANY");
  const [q, setQ] = useState("");
  const [forms, setForms] = useState<{ empNo: string; name: string; kind: FormKind } | null>(null);

  useEffect(() => {
    request<Data & { success: boolean }>("/gratuity").then(setData).catch((e) => setError(e instanceof Error ? e.message : "Could not load."));
  }, []);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.rows ?? []).filter((r) => r.group === tab && (!s || r.name.toLowerCase().includes(s) || r.empNo.toLowerCase().includes(s) || (r.department ?? "").toLowerCase().includes(s)));
  }, [data, tab, q]);
  const count = (g: "COMPANY" | "CONTRACTOR") => data?.rows.filter((r) => r.group === g && r.stage === "CURRENT").length ?? 0;

  const GROUPS = [
    { stage: "CURRENT", title: "Currently on gratuity" },
    { stage: "UPCOMING", title: "Upcoming: reaching it within 2 years" },
    { stage: "LATER", title: "Everyone else: more than 2 years away" },
  ] as const;
  const HEAD = ["Emp code", "Name", "Department", "Joining date", "Total years", "Current Basic", "CTC", "Amount to pay", ""];

  const total = rows.filter((r) => r.stage === "CURRENT").reduce((s, r) => s + r.amount, 0);
  const r = data?.rules;

  return (
    <PageContainer title="Gratuity">
      <div className="space-y-4">
        {error && <div className="rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>}
        <div className="flex flex-wrap items-center gap-3">
          <Tabs value={tab} onValueChange={(v) => setTab(v as "COMPANY" | "CONTRACTOR")}>
            <TabsList>
              <TabsTrigger value="COMPANY">Company employees ({count("COMPANY")})</TabsTrigger>
              <TabsTrigger value="CONTRACTOR">Contractor employees ({count("CONTRACTOR")})</TabsTrigger>
            </TabsList>
          </Tabs>
          <Input className="max-w-xs" placeholder="Search name, code or department" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="ml-auto text-body text-muted-foreground">Total to pay: <span className="font-semibold text-foreground">{money(total)}</span></div>
        </div>
        <div className="overflow-x-auto rounded-card border border-border bg-card">
          <table className="w-full min-w-[900px] text-left text-body">
            <thead className="bg-muted/60 text-caption font-semibold text-muted-foreground"><tr>{HEAD.map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
            <tbody>
              {!data && !error && <tr><td colSpan={9} className="py-6 text-center text-muted-foreground">Loading...</td></tr>}
              {data && GROUPS.map((g) => {
                const list = rows.filter((x) => x.stage === g.stage);
                return (
                  <Fragment key={g.stage}>
                    <tr className="border-t border-border bg-muted"><td colSpan={9} className="px-3 py-2 text-section font-bold text-foreground">{g.title} <span className="font-normal text-muted-foreground">({list.length} {list.length === 1 ? "employee" : "employees"})</span></td></tr>
                    {list.length === 0 && <tr className="border-t border-border"><td colSpan={9} className="px-3 py-3 text-center text-caption text-muted-foreground">Nobody here.</td></tr>}
                    {list.map((x) => (
                      <tr key={x.empNo} className="cursor-pointer border-t border-border" onClick={() => setForms({ empNo: x.empNo, name: x.name, kind: "gg" })}>
                        <td className="px-3 py-2 font-mono font-bold text-primary">{x.empNo}</td>
                        <td className="px-3 py-2 font-medium text-foreground"><span className="line-clamp-2 break-words">{x.name}</span></td>
                        <td className="px-3 py-2 text-muted-foreground"><span className="line-clamp-2 break-words">{x.department ?? "-"}</span></td>
                        <td className="whitespace-nowrap px-3 py-2">{x.joinedOn ? day(x.joinedOn) : "-"}</td>
                        <td className="px-3 py-2 font-semibold tabular">{x.years}</td>
                        <td className="px-3 py-2 font-mono">{money(x.currentBasic)}</td>
                        <td className="px-3 py-2 font-mono">{money(x.ctcAnnual)}</td>
                        <td className="px-3 py-2 font-mono font-semibold">{x.stage === "CURRENT" ? money(x.amount) : "-"}</td>
                        <td className="px-2 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                          <DropdownMenu>
                            <DropdownMenuTrigger aria-label={`Claim forms for ${x.name}`} title="Claim forms" className="inline-flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-primary"><Download className="h-4 w-4" /></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {FORM_CHOICES.map((c) => <DropdownMenuItem key={c.kind} onSelect={() => setForms({ empNo: x.empNo, name: x.name, kind: c.kind })}>{c.label}</DropdownMenuItem>)}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {forms && <GratuityForms {...forms} onKind={(kind) => setForms({ ...forms, kind })} onClose={() => setForms(null)} />}
    </PageContainer>
  );
}

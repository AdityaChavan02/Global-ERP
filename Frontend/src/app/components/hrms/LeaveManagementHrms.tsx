import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { GridTable } from "../ui/grid-table";
import { InsightsSection } from "../ui/insights-section";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { Bars } from "../charts/kit";
import { Tiles } from "./ReviewKit";
import ReminderButton from "../reminders/ReminderButton";
import LeaveSheetHrms from "./LeaveSheetHrms";
import ArrearsHrms from "./ArrearsHrms";
import LateStayHrms from "./LateStayHrms";
import { hrmsApi, LEAVE_TYPE_LABELS, OrgLeaveApplicationRow, OrgLeaveOverviewRow, LeaveSheet, ArrearsResponse, ArrearsRow } from "../../services/hrmsApi";
import { getCurrentUser, hasArea, managesArea, worksFor } from "../../utils/auth";

const n1 = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const fmt = (d: string) => new Date(d).toLocaleDateString("en-GB");
const STATUS_TONE: Record<string, "secondary" | "warning" | "success" | "critical"> = { PENDING: "warning", APPROVED: "success", REJECTED: "critical", CANCELLED: "secondary" };
const STAGE: Record<string, string> = { MANAGER: "Department head", HR: "HR", DIRECTOR: "Director", MANAGEMENT_OVERRIDE: "Management" };

type TabId = "quick" | "requests" | "sheet" | "arrears" | "waivers";

interface QuickRow {
  empNo: string; name: string; department: string | null;
  leaveEarned: number; leaveLeft: number; arrearsEarned: number; arrearsLeft: number; pending: number;
}

/**
 * Leave Management for HR: insights on top (fold away with the arrow), one search and filter row, and browser-style
 * tabs below. Arrears are not typed in here; they are counted from attendance.
 */
export default function LeaveManagementHrms({ approvals, approvalCount, orgOverview, orgApplications, loadingApplications, onApply }: {
  approvals: ReactNode;
  approvalCount: number;
  orgOverview: OrgLeaveOverviewRow[];
  orgApplications: OrgLeaveApplicationRow[];
  loadingApplications: boolean;
  onApply?: () => void;
}) {
  const user = getCurrentUser();
  const wholeCompany = worksFor(user, "leave");
  const canWaivers = hasArea(user, "late_stay");
  const [tab, setTab] = useState<TabId>("quick");
  const [search, setSearch] = useState("");
  const [dept, setDept] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [person, setPerson] = useState<string | null>(null);
  // Slots the tabs fill: their date controls sit with the search row, the waiver charts sit under Insights.
  const [controlsSlot, setControlsSlot] = useState<HTMLElement | null>(null);
  const [insightsSlot, setInsightsSlot] = useState<HTMLElement | null>(null);

  const [sheet, setSheet] = useState<LeaveSheet | null>(null);
  const [arrears, setArrears] = useState<ArrearsResponse | null>(null);
  useEffect(() => {
    let live = true;
    hrmsApi.getLeaveSheet().then((r) => { if (live) setSheet(r.data ?? null); }).catch(() => undefined);
    if (wholeCompany) { const d = new Date(); hrmsApi.getArrears(d.getMonth() + 1, d.getFullYear()).then((r) => { if (live) setArrears(r); }).catch(() => undefined); }
    return () => { live = false; };
  }, [wholeCompany]);

  const departments = useMemo(() => [...new Set(orgOverview.map((r) => r.department).filter(Boolean) as string[])].sort(), [orgOverview]);
  const q = search.trim().toLowerCase();
  const matches = (name: string, empNo: string, department: string | null) =>
    (dept === "ALL" || department === dept) && (!q || `${name} ${empNo} ${department ?? ""}`.toLowerCase().includes(q));

  const sheetRow = (empNo: string) => sheet?.rows.find((r) => r.empNo === empNo);
  const arrearsRow = (empNo: string): ArrearsRow | undefined => arrears?.rows.find((r) => r.empNo === empNo);

  const quickRows: QuickRow[] = useMemo(() => orgOverview.filter((r) => matches(r.name, r.empNo, r.department)).map((r) => {
    const s = sheetRow(r.empNo); const a = arrearsRow(r.empNo);
    return {
      empNo: r.empNo, name: r.name, department: r.department,
      leaveEarned: s?.generatedTotal ?? 0, leaveLeft: s?.balance ?? r.totalLeft,
      arrearsEarned: a ? a.months.reduce((t, m) => t + m.earned, 0) : 0, arrearsLeft: a?.closing ?? 0,
      pending: r.pendingApplications,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [orgOverview, sheet, arrears, q, dept]);

  const applications = useMemo(() => orgApplications.filter((a) => matches(a.employeeName, a.empNo, a.department) && (status === "ALL" || a.status === status)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orgApplications, q, dept, status]);

  // ---- insights ----
  const onLeaveToday = orgOverview.filter((r) => r.onLeaveToday).length;
  const leaveLeftTotal = sheet?.totals.balance ?? orgOverview.reduce((t, r) => t + r.totalLeft, 0);
  const arrearsLeftTotal = (arrears?.rows ?? []).reduce((t, r) => t + r.closing, 0);
  const byMonth = (sheet?.months ?? []).map((m, i) => ({ name: m.label, taken: sheet?.totals.utilised[i] ?? 0 }));

  const quickColumns: ColumnDef<QuickRow, any>[] = [
    { id: "name", header: "Employee", accessorFn: (r) => r.name, cell: ({ row }) => (<div><div className="font-medium text-foreground">{row.original.name}</div><div className="text-caption text-muted-foreground">{row.original.empNo}</div></div>) },
    { id: "dept", header: "Department", accessorFn: (r) => r.department ?? "", cell: ({ getValue }) => <span className="text-muted-foreground">{(getValue() as string) || "-"}</span> },
    { id: "le", header: "Leave earned", accessorFn: (r) => r.leaveEarned, cell: ({ getValue }) => <span className="tabular-nums">{n1(getValue() as number)}</span> },
    { id: "ll", header: "Leave left", accessorFn: (r) => r.leaveLeft, cell: ({ getValue }) => { const v = getValue() as number; return <span className={`tabular-nums font-semibold ${v < 0 ? "text-destructive" : ""}`}>{n1(v)}</span>; } },
    ...(wholeCompany ? [
      { id: "ae", header: "Arrears earned", accessorFn: (r: QuickRow) => r.arrearsEarned, cell: ({ getValue }: { getValue: () => unknown }) => <span className="tabular-nums">{n1(getValue() as number)}</span> },
      { id: "al", header: "Arrears left", accessorFn: (r: QuickRow) => r.arrearsLeft, cell: ({ getValue }: { getValue: () => unknown }) => <span className="tabular-nums font-semibold">{n1(getValue() as number)}</span> },
    ] as ColumnDef<QuickRow, any>[] : []),
    { id: "pend", header: "Applications pending", accessorFn: (r) => r.pending, cell: ({ getValue }) => { const v = getValue() as number; return v > 0 ? <Badge variant="warning">{v}</Badge> : <span className="text-muted-foreground">0</span>; } },
  ];

  const appColumns: ColumnDef<OrgLeaveApplicationRow, any>[] = [
    { id: "emp", header: "Employee", accessorFn: (a) => a.employeeName, cell: ({ row }) => (<div><div className="font-medium text-foreground">{row.original.employeeName}</div><div className="text-caption text-muted-foreground">{row.original.empNo}{row.original.department ? ` · ${row.original.department}` : ""}</div></div>) },
    { id: "type", header: "Type", accessorFn: (a) => LEAVE_TYPE_LABELS[a.leaveType], cell: ({ row }) => <span>{LEAVE_TYPE_LABELS[row.original.leaveType]}{row.original.halfDay && <span className="text-caption text-muted-foreground"> (half day)</span>}</span> },
    { id: "dates", header: "Dates", accessorFn: (a) => a.startDate, cell: ({ row }) => <span className="text-muted-foreground">{fmt(row.original.startDate)}{row.original.startDate !== row.original.endDate ? ` - ${fmt(row.original.endDate)}` : ""}</span> },
    { id: "status", header: "Status", accessorFn: (a) => a.status, cell: ({ row }) => <Badge variant={STATUS_TONE[row.original.status]}>{row.original.status}</Badge> },
    { id: "stage", header: "Stage", accessorFn: (a) => a.stage ?? "", cell: ({ row }) => <span className="text-muted-foreground">{row.original.stage ? STAGE[row.original.stage] ?? row.original.stage : "-"}</span> },
    { id: "applied", header: "Applied", accessorFn: (a) => a.appliedAt, cell: ({ row }) => <span className="text-muted-foreground">{fmt(row.original.appliedAt)}</span> },
    { id: "remind", header: "", enableSorting: false, enableHiding: false, cell: ({ row }) => (<span onClick={(e) => e.stopPropagation()}><ReminderButton entityType="LeaveApplication" entityId={row.original.id} title={`Leave: ${row.original.employeeName} - ${LEAVE_TYPE_LABELS[row.original.leaveType]} ${fmt(row.original.startDate)}`} /></span>) },
  ];

  const tabs: { id: TabId; label: string; show: boolean }[] = [
    { id: "quick", label: "Quick view", show: true },
    { id: "requests", label: `Requests${approvalCount > 0 ? ` (${approvalCount})` : ""}`, show: true },
    { id: "sheet", label: "Leave sheet", show: true },
    { id: "arrears", label: "Arrears", show: wholeCompany },
    { id: "waivers", label: "Waivers", show: canWaivers },
  ];

  return (
    <div className="space-y-5">
      {managesArea(user, "leave") && onApply && (
        <div className="flex justify-end"><Button write onClick={onApply}>Apply leave for someone</Button></div>
      )}

      <InsightsSection id="leave-management">
        <div className="space-y-4">
          <Tiles items={[
            { label: "Waiting for approval", value: approvalCount, tone: approvalCount ? "text-warn" : "text-foreground" },
            { label: "On leave today", value: onLeaveToday },
            { label: "Leave left, everyone", value: n1(leaveLeftTotal) },
            ...(wholeCompany ? [{ label: "Arrears left, everyone", value: n1(arrearsLeftTotal) }] : []),
          ]} />
          {byMonth.some((m) => m.taken > 0) && (
            <div>
              <div className="mb-1 text-body font-semibold text-foreground">Leave taken each month</div>
              <Bars data={byMonth} xKey="name" series={[{ key: "taken", name: "Days of leave", tone: "indigo" }]} height={180} />
            </div>
          )}
          <div ref={setInsightsSlot} />
        </div>
      </InsightsSection>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input aria-label="Search" placeholder="Search by name, employee no. or department" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
        </div>
        <Select value={dept} onValueChange={setDept}>
          <SelectTrigger className="w-48" aria-label="Department"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All departments</SelectItem>
            {departments.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
          </SelectContent>
        </Select>
        {tab === "requests" && (
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-40" aria-label="Status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              <SelectItem value="PENDING">Pending</SelectItem>
              <SelectItem value="APPROVED">Approved</SelectItem>
              <SelectItem value="REJECTED">Rejected</SelectItem>
              <SelectItem value="CANCELLED">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        )}
        <div ref={setControlsSlot} className="ml-auto" />
      </div>

      {/* What is waiting for this person comes before the tabs: a department head must not have to go looking for it. */}
      {approvals}

      <div role="tablist" aria-label="Leave management" className="flex gap-1 overflow-x-auto border-b border-border">
        {tabs.filter((t) => t.show).map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-body font-medium transition-colors ${tab === t.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="min-w-0">
        {tab === "quick" && <GridTable<QuickRow> data={quickRows} columns={quickColumns} getRowId={(r) => r.empNo} emptyText="No employees found." onRowClick={(r) => setPerson(r.empNo)} storageKey="leave-quick" />}
        {tab === "requests" && (
          <div className="space-y-4">
            <GridTable<OrgLeaveApplicationRow> data={applications} columns={appColumns} getRowId={(a) => a.id} loading={loadingApplications} emptyText="No applications found." storageKey="leave-requests" />
          </div>
        )}
        {tab === "sheet" && <LeaveSheetHrms search={`${search} ${dept === "ALL" ? "" : dept}`.trim()} controlsSlot={controlsSlot} />}
        {tab === "arrears" && wholeCompany && <ArrearsHrms search={search} department={dept} onPerson={setPerson} controlsSlot={controlsSlot} />}
        {tab === "waivers" && canWaivers && <LateStayHrms mode="manage" embedded search={search} dept={dept} insightsSlot={insightsSlot} />}
      </div>

      <PersonDrawer empNo={person} onClose={() => setPerson(null)} overview={orgOverview.find((r) => r.empNo === person)} sheetRow={person ? sheetRow(person) : undefined} months={sheet?.months ?? []}
        arrearsRow={person ? arrearsRow(person) : undefined} applications={orgApplications.filter((a) => a.empNo === person)} />
    </div>
  );
}

/** One person's whole leave picture: leave by month, arrears by month and their applications. */
function PersonDrawer({ empNo, onClose, overview, sheetRow, months, arrearsRow, applications }: {
  empNo: string | null; onClose: () => void; overview?: OrgLeaveOverviewRow; sheetRow?: LeaveSheet["rows"][number]; months: LeaveSheet["months"]; arrearsRow?: ArrearsRow; applications: OrgLeaveApplicationRow[];
}) {
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const th = "px-3 py-2 text-left text-caption font-medium text-muted-foreground";
  const td = "px-3 py-2 text-body tabular-nums";
  return (
    <ResizableDrawer open={!!empNo} onClose={onClose} title={overview?.name ?? empNo ?? ""} subtitle={[overview?.designation, overview?.department, empNo].filter(Boolean).join(" · ")}>
      <div className="space-y-6 p-4">
        <Tiles items={[
          { label: "Leave earned", value: n1(sheetRow?.generatedTotal ?? 0), hint: sheetRow?.thisYearLabel },
          { label: "Leave left", value: n1(sheetRow?.balance ?? overview?.totalLeft ?? 0) },
          { label: "Arrears earned", value: n1(arrearsRow ? arrearsRow.months.reduce((t, m) => t + m.earned, 0) : 0) },
          { label: "Arrears left", value: n1(arrearsRow?.closing ?? 0) },
        ]} />

        {sheetRow && (
          <section>
            <h3 className="mb-2 text-body font-semibold text-foreground">Leave by month</h3>
            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full min-w-max border-collapse">
                <thead className="bg-muted"><tr><th className={th}>Month</th><th className={th}>Earned</th><th className={th}>Used</th></tr></thead>
                <tbody>
                  {months.map((m, i) => (
                    <tr key={`${m.year}-${m.month}`} className="border-t border-border"><td className={td}>{m.label}</td><td className={td}>{n1(sheetRow.generated[i] ?? 0)}</td><td className={td}>{n1(sheetRow.utilised[i] ?? 0)}</td></tr>
                  ))}
                  <tr className="border-t border-border bg-muted/60 font-semibold"><td className={td}>Total</td><td className={td}>{n1(sheetRow.generatedTotal)}</td><td className={td}>{n1(sheetRow.utilisedTotal)}</td></tr>
                </tbody>
              </table>
            </div>
          </section>
        )}

        {arrearsRow && (
          <section>
            <h3 className="mb-2 text-body font-semibold text-foreground">Arrears and comp-off by month</h3>
            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full min-w-max border-collapse">
                <thead className="bg-muted"><tr><th className={th}>Month</th><th className={th}>Brought forward</th><th className={th}>Earned</th><th className={th}>Lost</th><th className={th}>Adjusted</th><th className={th}>Left</th></tr></thead>
                <tbody>
                  {arrearsRow.months.map((m) => (
                    <tr key={`${m.year}-${m.month}`} className="border-t border-border"><td className={td}>{MON[m.month - 1]} {m.year}</td><td className={td}>{n1(m.opening)}</td><td className={td}>{n1(m.earned)}</td><td className={td}>{n1(m.absences)}</td><td className={td}>{n1(m.adjusted)}</td><td className={`${td} font-semibold`}>{n1(m.closing)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section>
          <h3 className="mb-2 text-body font-semibold text-foreground">Applications</h3>
          {applications.length === 0 ? <p className="text-body text-muted-foreground">No applications.</p> : (
            <ul className="divide-y divide-border rounded-card border border-border">
              {applications.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5 text-body">
                  <span className="font-medium">{LEAVE_TYPE_LABELS[a.leaveType]}{a.halfDay ? " (half day)" : ""}</span>
                  <span className="text-muted-foreground">{fmt(a.startDate)}{a.startDate !== a.endDate ? ` - ${fmt(a.endDate)}` : ""}</span>
                  <span className="flex-1" />
                  <Badge variant={STATUS_TONE[a.status]}>{a.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </ResizableDrawer>
  );
}

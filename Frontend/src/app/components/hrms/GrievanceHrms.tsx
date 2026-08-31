import { FormEvent, useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Search } from "lucide-react";
import { hrmsApi, Grievance, GrievanceStatus } from "../../services/hrmsApi";

function getMyEmpno(): string | null {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    return JSON.parse(raw)?.employee_id ?? null;
  } catch {
    return null;
  }
}

function getCurrentRole(): "HR" | "ADMIN" | "EMPLOYEE" {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return "EMPLOYEE";
    return JSON.parse(raw)?.role ?? "EMPLOYEE";
  } catch {
    return "EMPLOYEE";
  }
}

const STATUS_STYLES: Record<GrievanceStatus, string> = {
  OPEN: "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-400 dark:border-amber-900",
  IN_PROGRESS: "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-400 dark:border-blue-900",
  RESOLVED: "bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-400 border-green-200 dark:border-green-900",
  CLOSED: "bg-muted text-muted-foreground border-border",
};

const NEXT_STATUSES: Record<GrievanceStatus, GrievanceStatus[]> = {
  OPEN: ["IN_PROGRESS", "RESOLVED", "CLOSED"],
  IN_PROGRESS: ["RESOLVED", "CLOSED"],
  RESOLVED: ["CLOSED", "IN_PROGRESS"],
  CLOSED: [],
};

function fmt(iso: string): string {
  return new Date(iso).toLocaleDateString();
}

function isOverdue(g: Grievance): boolean {
  return (g.status === "OPEN" || g.status === "IN_PROGRESS") && new Date(g.slaDeadline) < new Date();
}

export default function GrievanceHrms() {
  const empno = getMyEmpno();
  const role = getCurrentRole();
  const isHrOrAdmin = role === "HR" || role === "ADMIN";

  const [myGrievances, setMyGrievances] = useState<Grievance[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingMine, setLoadingMine] = useState(true);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const [queue, setQueue] = useState<Grievance[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [statusFilter, setStatusFilter] = useState<GrievanceStatus | "ALL">("ALL");
  const [resolutionDrafts, setResolutionDrafts] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);

  async function loadMine() {
    setLoadingMine(true);
    try {
      const res = await hrmsApi.listMyGrievances();
      setMyGrievances(res.data ?? []);
    } catch {
      setMyGrievances([]);
    } finally {
      setLoadingMine(false);
    }
  }

  async function loadQueue() {
    if (!isHrOrAdmin) return;
    setLoadingQueue(true);
    setQueueError(null);
    try {
      const res = await hrmsApi.listAllGrievances(statusFilter === "ALL" ? undefined : statusFilter);
      setQueue(res.data ?? []);
    } catch (e: any) {
      setQueueError(e?.message ?? "Failed to load the issue queue.");
    } finally {
      setLoadingQueue(false);
    }
  }

  useEffect(() => {
    loadMine();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      setSubmitError("Subject and description are required.");
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);
    try {
      await hrmsApi.submitGrievance(subject.trim(), description.trim());
      setSubmitSuccess("Your issue has been submitted to HR.");
      setSubject("");
      setDescription("");
      loadMine();
    } catch (e: any) {
      setSubmitError(e?.message ?? "Failed to submit issue.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateStatus(g: Grievance, status: GrievanceStatus) {
    const needsResolution = (status === "RESOLVED" || status === "CLOSED") && !g.resolution && !resolutionDrafts[g.id]?.trim();
    if (needsResolution) {
      setQueueError("Add a resolution note before resolving or closing this issue.");
      return;
    }
    setUpdatingId(g.id);
    setQueueError(null);
    try {
      await hrmsApi.updateGrievanceStatus(g.id, status, resolutionDrafts[g.id]?.trim() || undefined);
      loadQueue();
    } catch (e: any) {
      setQueueError(e?.message ?? "Failed to update status.");
    } finally {
      setUpdatingId(null);
    }
  }

  const filteredGrievances = myGrievances.filter((g) => {
    const q = searchQuery.toLowerCase();
    return (
      g.subject.toLowerCase().includes(q) ||
      g.status.toLowerCase().replace("_", " ").includes(q) ||
      (g.resolution || "").toLowerCase().includes(q)
    );
  });

  if (!empno) {
    return (
      <PageContainer title="Grievance / Issue Management">
        <Card className="border-border max-w-2xl">
          <CardContent className="pt-6 text-sm text-muted-foreground text-center py-8">
            No employee record is linked to this account.
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer title="Grievance / Issue Management">
      <Tabs defaultValue="mine" className="w-full">
        <TabsList>
          <TabsTrigger value="mine">Raise an Issue</TabsTrigger>
          {isHrOrAdmin && (
            <TabsTrigger value="queue">
              Issue Queue
              {queue.filter((g) => g.status === "OPEN").length > 0 && (
                <Badge className="ml-1.5 h-4 min-w-4 px-1 flex items-center justify-center text-[10px] bg-red-500 text-white border-0">
                  {queue.filter((g) => g.status === "OPEN").length}
                </Badge>
              )}
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="mine" className="space-y-6 mt-4">
          <Card className="border-border max-w-2xl">
            <CardContent className="pt-6">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Raise an Issue</div>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label className="mb-1.5">Subject</Label>
                  <Input value={subject} onChange={(e) => setSubject(e.target.value)} required />
                </div>
                <div>
                  <Label className="mb-1.5">Description</Label>
                  <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} required />
                </div>
                {submitError && (
                  <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3">{submitError}</div>
                )}
                {submitSuccess && (
                  <div className="text-sm text-green-700 dark:text-green-400 bg-green-100/60 dark:bg-green-950/40 border border-green-200 dark:border-green-900 rounded-lg px-4 py-3">
                    {submitSuccess}
                  </div>
                )}
                <Button type="submit" disabled={submitting}>{submitting ? "Submitting…" : "Submit Issue"}</Button>
              </form>
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-3">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">My Issues</div>
                <div className="relative sm:max-w-xs w-full">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search issues..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8"
                  />
                </div>
              </div>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Subject</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Raised</TableHead>
                      <TableHead>Resolution</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingMine && (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-muted-foreground py-8">Loading…</TableCell>
                      </TableRow>
                    )}
                    {!loadingMine && filteredGrievances.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-muted-foreground py-8">No issues found.</TableCell>
                      </TableRow>
                    )}
                    {!loadingMine &&
                      filteredGrievances.map((g) => (
                        <TableRow key={g.id} className="hover:bg-muted">
                          <TableCell className="font-medium text-foreground">{g.subject}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className={STATUS_STYLES[g.status]}>{g.status.replace("_", " ")}</Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground">{fmt(g.createdAt)}</TableCell>
                          <TableCell className="text-muted-foreground max-w-xs truncate">{g.resolution || "—"}</TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {isHrOrAdmin && (
          <TabsContent value="queue" className="mt-4">
            <Card className="border-border">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Issue Queue</div>
                  <div className="flex gap-1">
                    {(["ALL", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const).map((s) => (
                      <button
                        key={s}
                        onClick={() => setStatusFilter(s)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                          statusFilter === s ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70"
                        }`}
                      >
                        {s.replace("_", " ")}
                      </button>
                    ))}
                  </div>
                </div>
                {queueError && (
                  <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3 mb-4">{queueError}</div>
                )}
                <div className="space-y-3">
                  {loadingQueue && <div className="text-sm text-muted-foreground py-8 text-center">Loading…</div>}
                  {!loadingQueue && queue.length === 0 && (
                    <div className="text-sm text-muted-foreground py-8 text-center">No issues in this view.</div>
                  )}
                  {!loadingQueue &&
                    queue.map((g) => {
                      const overdue = isOverdue(g);
                      const nextOptions = NEXT_STATUSES[g.status];
                      return (
                        <div key={g.id} className="rounded-lg border border-border p-4">
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <div className="font-medium text-foreground">{g.subject}</div>
                              <div className="text-xs text-muted-foreground mt-0.5">
                                {g.employee?.name ?? g.employeeId} · Raised {fmt(g.createdAt)} · SLA {fmt(g.slaDeadline)}
                                {overdue && <span className="text-destructive font-medium"> · Overdue</span>}
                              </div>
                              <p className="text-sm text-muted-foreground mt-2">{g.description}</p>
                              {g.resolution && <p className="text-sm text-foreground mt-2"><span className="font-medium">Resolution:</span> {g.resolution}</p>}
                            </div>
                            <Badge variant="outline" className={STATUS_STYLES[g.status]}>{g.status.replace("_", " ")}</Badge>
                          </div>
                          {nextOptions.length > 0 && (
                            <div className="mt-3 space-y-2">
                              <Textarea
                                placeholder="Resolution note (required to resolve or close)…"
                                value={resolutionDrafts[g.id] ?? ""}
                                onChange={(e) => setResolutionDrafts((p) => ({ ...p, [g.id]: e.target.value }))}
                                rows={2}
                              />
                              <div className="flex gap-2">
                                {nextOptions.map((next) => (
                                  <Button
                                    key={next}
                                    size="sm"
                                    variant={next === "RESOLVED" ? "default" : "outline"}
                                    disabled={updatingId === g.id}
                                    onClick={() => handleUpdateStatus(g, next)}
                                  >
                                    {updatingId === g.id ? "…" : `Move to ${next.replace("_", " ")}`}
                                  </Button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </PageContainer>
  );
}

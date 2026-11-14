import { useCallback, useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { notify } from "../ui/notify";
import { hrmsApi, AccessPreset, AccessUser } from "../../services/hrmsApi";

/** HR picks, for each person, what they can see and do. Plain choices, no boxes to tick. */
export default function AccessRolesHrms() {
  const [users, setUsers] = useState<AccessUser[] | null>(null);
  const [presets, setPresets] = useState<AccessPreset[]>([]);
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(() => {
    hrmsApi.listAccessUsers().then((r) => setUsers(r.data ?? [])).catch(() => setUsers([]));
    hrmsApi.listAccessPresets().then((r) => setPresets(r.data?.presets ?? [])).catch(() => setPresets([]));
  }, []);
  useEffect(() => load(), [load]);

  async function change(u: AccessUser, preset: string) {
    setBusy(u.id);
    try {
      const r = await hrmsApi.setAccessPreset(u.id, preset);
      notify.success(r.message || "Access saved.");
      load();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not save access.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <PageContainer title="Access & Roles">
      <p className="text-body text-muted-foreground mb-6 max-w-2xl">
        Choose what each person can see and do. A change applies the next time they sign in.
      </p>

      <Card className="border-border mb-6">
        <CardContent className="pt-6 space-y-3">
          <div className="text-overline text-muted-foreground">What each level means</div>
          {presets.map((p) => (
            <div key={p.key} className="text-body">
              <span className="font-medium text-foreground">{p.label}: </span>
              <span className="text-muted-foreground">{p.description}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardContent className="pt-6">
          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Designation</TableHead>
                  <TableHead className="min-w-[260px]">Access</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users === null && (
                  <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">Loading...</TableCell></TableRow>
                )}
                {users?.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="tabular text-muted-foreground">{u.empNo}</TableCell>
                    <TableCell className="font-medium text-foreground">{u.name}</TableCell>
                    <TableCell className="text-muted-foreground">{u.department ?? "-"}</TableCell>
                    <TableCell className="text-muted-foreground">{u.designation ?? "-"}</TableCell>
                    <TableCell>
                      {u.locked ? (
                        <span className="text-caption text-muted-foreground">Set by the administrator</span>
                      ) : (
                        <Select value={u.preset} disabled={busy === u.id} onValueChange={(v) => change(u, v)}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {presets.map((p) => (
                              <SelectItem key={p.key} value={p.key}>{p.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </PageContainer>
  );
}

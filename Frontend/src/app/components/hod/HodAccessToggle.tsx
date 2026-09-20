import { useState, useEffect } from "react";
import { getPmgProjectAccessRules, togglePmgProjectAccess, PmgProjectAccess } from "../../services/financeApi";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Switch } from "../ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";

export default function HodAccessToggle() {
  const [rules, setRules] = useState<PmgProjectAccess[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const loadRules = async () => {
    try {
      const res = await getPmgProjectAccessRules();
      if (res.success && res.access) {
        // In a real implementation, the backend would ONLY return rules for employees under this HOD
        // Since we didn't add a specific route for "My Team's Rules", we just use the global fetch here
        // and assume the backend will enforce HOD-only access for toggling.
        setRules(res.access);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadRules();
  }, []);

  const handleToggle = async (ruleId: string, currentStatus: boolean) => {
    setLoadingId(ruleId);
    try {
      const res = await togglePmgProjectAccess(ruleId, !currentStatus);
      if (res.success) {
        loadRules();
      } else {
        alert("Failed to toggle access. Make sure you are the HOD for this employee.");
      }
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <Card className="max-w-4xl mx-auto mt-6">
      <CardHeader>
        <CardTitle>My Team's Project Access</CardTitle>
        <CardDescription>
          Toggle project access ON or OFF for employees in your department. These grants were created by PMG.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto border border-border rounded-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee ID</TableHead>
                <TableHead>Project ID</TableHead>
                <TableHead>Visibility</TableHead>
                <TableHead>Edit Rights</TableHead>
                <TableHead className="text-center">Active Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">No project access records found for your team.</TableCell></TableRow>
              ) : rules.map(r => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono font-semibold text-primary">{r.employeeId}</TableCell>
                  <TableCell className="font-mono">{r.projectId}</TableCell>
                  <TableCell className="text-muted-foreground">{r.visibilityLevel}</TableCell>
                  <TableCell className="text-muted-foreground">{r.canEdit ? "Yes" : "No"}</TableCell>
                  <TableCell className="text-center">
                    <div className="flex flex-col items-center gap-1">
                      <Switch
                        checked={r.isActive}
                        disabled={loadingId === r.id}
                        onCheckedChange={() => handleToggle(r.id, r.isActive)}
                      />
                      <span className="text-overline text-muted-foreground/70">
                        {r.isActive ? "Granted" : "Revoked"}
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

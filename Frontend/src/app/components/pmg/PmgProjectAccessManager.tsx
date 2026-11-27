import React, { useState, useEffect } from "react";
import { getPmgProjectAccessRules, grantPmgProjectAccess, PmgProjectAccess } from "../../services/financeApi";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Checkbox } from "../ui/checkbox";
import { Badge } from "../ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";

// Note: In a real implementation you'd fetch the actual projects and employees
// For this standalone component, we provide inputs for their IDs

export default function PmgProjectAccessManager() {
  const [rules, setRules] = useState<PmgProjectAccess[]>([]);
  const [projectId, setProjectId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [visibilityLevel, setVisibilityLevel] = useState("Basic");
  const [canEdit, setCanEdit] = useState(false);
  const [loading, setLoading] = useState(false);

  const loadRules = async () => {
    try {
      const res = await getPmgProjectAccessRules();
      if (res.success && res.access) {
        setRules(res.access);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadRules();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await grantPmgProjectAccess({ projectId, employeeId, visibilityLevel, canEdit });
      if (res.success) {
        alert("Access granted successfully");
        setProjectId("");
        setEmployeeId("");
        setCanEdit(false);
        loadRules();
      } else {
        alert("Failed to grant access");
      }
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="max-w-4xl mx-auto mt-6">
      <CardHeader>
        <CardTitle>PMG Project Access Manager</CardTitle>
        <CardDescription>
          Assign data visibility and edit rights to specific employees for projects. Only PMG can grant these rights.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="mb-8 grid grid-cols-1 @lg:grid-cols-5 gap-4 items-end bg-muted p-4 rounded-card border border-border">
          <div className="space-y-1.5">
            <Label htmlFor="pmg-access-project">Project ID</Label>
            <Input id="pmg-access-project" required type="text" value={projectId} onChange={e => setProjectId(e.target.value)} placeholder="e.g. 1007" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pmg-access-employee">Employee ID</Label>
            <Input id="pmg-access-employee" required type="text" value={employeeId} onChange={e => setEmployeeId(e.target.value)} placeholder="e.g. EMP001" />
          </div>
          <div className="space-y-1.5">
            <Label>Visibility Level</Label>
            <Select value={visibilityLevel} onValueChange={setVisibilityLevel}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Basic">Basic (Status only)</SelectItem>
                <SelectItem value="Financials">Financials (Billing &amp; Collections)</SelectItem>
                <SelectItem value="Full">Full Access</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center h-9">
            <Label className="flex items-center gap-2 cursor-pointer">
              <Checkbox checked={canEdit} onCheckedChange={v => setCanEdit(v === true)} />
              Allow Editing
            </Label>
          </div>
          <div>
            <Button disabled={loading} type="submit" className="w-full">
              {loading ? "Saving..." : "Grant Access"}
            </Button>
          </div>
        </form>

        <div>
          <h3 className="text-label text-foreground mb-3">Current Active Grants</h3>
          <div className="overflow-x-auto border border-border rounded-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Project ID</TableHead>
                  <TableHead>Employee ID</TableHead>
                  <TableHead>Visibility</TableHead>
                  <TableHead>Can Edit?</TableHead>
                  <TableHead>Status (by HOD)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rules.length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">No access rules found.</TableCell></TableRow>
                ) : rules.map(r => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono">{r.projectId}</TableCell>
                    <TableCell className="font-mono">{r.employeeId}</TableCell>
                    <TableCell>{r.visibilityLevel}</TableCell>
                    <TableCell>
                      {r.canEdit ? <span className="text-good font-semibold">Yes</span> : <span className="text-muted-foreground/70">No</span>}
                    </TableCell>
                    <TableCell>
                      {r.isActive ? <Badge variant="success">Active</Badge> : <Badge variant="critical">Revoked</Badge>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

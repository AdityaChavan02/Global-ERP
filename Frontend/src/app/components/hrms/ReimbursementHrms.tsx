import React, { useState, useEffect } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { DatePicker } from "../ui/date-picker";
import { getTravelClaims, createTravelClaim, TravelClaimRecord } from "../../services/financeApi";

export default function ReimbursementHrms() {
  const [claims, setClaims] = useState<TravelClaimRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState<Partial<TravelClaimRecord>>({
    clientBillable: "No",
    status: "Pending",
  });

  const fetchClaims = async () => {
    setLoading(true);
    try {
      const res = await getTravelClaims();
      if (res.success) {
        setClaims(res.claims);
      }
    } catch (error) {
      console.error("Error fetching travel claims:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClaims();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: Omit<TravelClaimRecord, "id"> = {
        employeeCode: formData.employeeCode || "",
        employeeName: formData.employeeName || "",
        projectCode: formData.projectCode || "",
        projectName: formData.projectName || "",
        department: formData.department || "",
        expenseDate: formData.expenseDate || "",
        expenseType: formData.expenseType || "",
        fromLocation: formData.fromLocation || "",
        toLocation: formData.toLocation || "",
        purpose: formData.purpose || "",
        expenseAmount: Number(formData.expenseAmount) || 0,
        clientBillable: (formData.clientBillable as "Yes" | "No") || "No",
        status: formData.status as any || "Pending",
        addedByRole: "HR/Admin", // Important: hardcoded as requested
      };

      const res = await createTravelClaim(payload);
      if (res.success) {
        alert("Claim created successfully!");
        setShowForm(false);
        setFormData({ clientBillable: "No", status: "Pending" });
        fetchClaims();
      }
    } catch (error: any) {
      alert("Error creating claim: " + (error.message || "Unknown error"));
    }
  };

  return (
    <PageContainer title="Reimbursements (Travel Claims)">
      <div className="flex justify-between items-center mb-6">
        <p className="text-muted-foreground">Manage and track travel claims for all employees.</p>
        <Button onClick={() => setShowForm(!showForm)}>
          {showForm ? "Cancel" : "Add New Claim"}
        </Button>
      </div>

      {showForm && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Create New Claim</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <Label className="text-label">Employee Code</Label>
                <Input name="employeeCode" value={formData.employeeCode || ""} onChange={handleChange} required />
              </div>
              <div className="space-y-1">
                <Label className="text-label">Employee Name</Label>
                <Input name="employeeName" value={formData.employeeName || ""} onChange={handleChange} required />
              </div>
              <div className="space-y-1">
                <Label className="text-label">Department</Label>
                <Input name="department" value={formData.department || ""} onChange={handleChange} required />
              </div>
              <div className="space-y-1">
                <Label className="text-label">Expense Date</Label>
                <DatePicker
                  value={formData.expenseDate || null}
                  onChange={(v) => setFormData({ ...formData, expenseDate: v ?? "" })}
                  className="w-full"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-label">Expense Type</Label>
                <Input name="expenseType" placeholder="e.g. Flights, Hotel" value={formData.expenseType || ""} onChange={handleChange} required />
              </div>
              <div className="space-y-1">
                <Label className="text-label">Expense Amount</Label>
                <Input type="number" name="expenseAmount" value={formData.expenseAmount || ""} onChange={handleChange} required />
              </div>
              <div className="space-y-1">
                <Label className="text-label">From Location</Label>
                <Input name="fromLocation" value={formData.fromLocation || ""} onChange={handleChange} />
              </div>
              <div className="space-y-1">
                <Label className="text-label">To Location</Label>
                <Input name="toLocation" value={formData.toLocation || ""} onChange={handleChange} />
              </div>
              <div className="space-y-1">
                <Label className="text-label">Purpose</Label>
                <Input name="purpose" value={formData.purpose || ""} onChange={handleChange} required />
              </div>
              <div className="space-y-1">
                <Label className="text-label">Project Code</Label>
                <Input name="projectCode" value={formData.projectCode || ""} onChange={handleChange} />
              </div>
              <div className="space-y-1">
                <Label className="text-label">Project Name</Label>
                <Input name="projectName" value={formData.projectName || ""} onChange={handleChange} />
              </div>
              <div className="space-y-1">
                <Label className="text-label">Client Billable</Label>
                <Select
                  value={formData.clientBillable}
                  onValueChange={(v) => setFormData({ ...formData, clientBillable: v as "Yes" | "No" })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Yes">Yes</SelectItem>
                    <SelectItem value="No">No</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-full mt-4 flex justify-end">
                <Button type="submit">Submit Claim</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="pt-6">
          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>EMP Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Added By Role</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-4 text-muted-foreground">Loading...</TableCell>
                  </TableRow>
                ) : claims.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-4 text-muted-foreground">No claims found.</TableCell>
                  </TableRow>
                ) : (
                  claims.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.employeeCode}</TableCell>
                      <TableCell>{c.employeeName}</TableCell>
                      <TableCell>{new Date(c.expenseDate).toLocaleDateString()}</TableCell>
                      <TableCell>{c.expenseType}</TableCell>
                      <TableCell>₹{c.expenseAmount.toLocaleString()}</TableCell>
                      <TableCell>
                        <Badge variant={c.status === 'Approved' ? 'success' : c.status === 'Pending' ? 'warning' : 'critical'}>
                          {c.status || "Pending"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{c.addedByRole || "Unknown"}</Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </PageContainer>
  );
}

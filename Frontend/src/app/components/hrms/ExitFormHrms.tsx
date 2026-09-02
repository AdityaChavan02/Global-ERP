import { useState } from "react";
import { request } from "../../services/apiClient";
import PageContainer from "../shell/PageContainer";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../ui/card";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Label } from "../ui/label";
import { DatePicker } from "../ui/date-picker";

export default function ExitFormHrms() {
  const [formData, setFormData] = useState({
    empNo: "",
    employeeName: "",
    resignationDate: "",
    lastWorkingDay: "",
    reason: "",
    noticePeriodServed: false,
    idCardReturned: false,
    laptopReturned: false,
    emailRevoked: false,
    duesCleared: false,
    knowledgeTransfer: false,
  });

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.resignationDate || !formData.lastWorkingDay) {
      setMessage({ type: "error", text: "Enter the resignation date and last working day." });
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch("/api/exit/clearance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      

      setMessage({ type: "success", text: "Exit clearance submitted successfully." });
      setFormData({
        empNo: "",
        employeeName: "",
        resignationDate: "",
        lastWorkingDay: "",
        reason: "",
        noticePeriodServed: false,
        idCardReturned: false,
        laptopReturned: false,
        emailRevoked: false,
        duesCleared: false,
        knowledgeTransfer: false,
      });
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "An error occurred" });
    } finally {
      setLoading(false);
    }
  };

  const handleCheckboxChange = (field: keyof typeof formData) => (checked: boolean) => {
    setFormData((prev) => ({ ...prev, [field]: checked }));
  };

  return (
    <PageContainer title="Exit Clearance" >
      <Card className="max-w-2xl mx-auto mt-6">
        <CardHeader>
          <CardTitle>Exit Clearance Form</CardTitle>
          <CardDescription>Submit clearance details for a departing employee.</CardDescription>
        </CardHeader>
        <CardContent>
          {message && (
            <div className={`mb-4 p-3 rounded-field text-caption ${message.type === "success" ? "bg-good-soft text-good" : "bg-crit-soft text-crit"}`}>
              {message.text}
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="empNo">Employee Number</Label>
                <Input
                  id="empNo"
                  required
                  value={formData.empNo}
                  onChange={(e) => setFormData({ ...formData, empNo: e.target.value })}
                  placeholder="e.g. EMP001"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="employeeName">Employee Name</Label>
                <Input
                  id="employeeName"
                  required
                  value={formData.employeeName}
                  onChange={(e) => setFormData({ ...formData, employeeName: e.target.value })}
                  placeholder="John Doe"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="resignationDate">Resignation Date</Label>
                <DatePicker
                  value={formData.resignationDate || null}
                  onChange={(v) => setFormData({ ...formData, resignationDate: v ?? "" })}
                  className="w-full"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastWorkingDay">Last Working Day</Label>
                <DatePicker
                  value={formData.lastWorkingDay || null}
                  onChange={(v) => setFormData({ ...formData, lastWorkingDay: v ?? "" })}
                  className="w-full"
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="reason">Reason for Leaving</Label>
                <Input
                  id="reason"
                  required
                  value={formData.reason}
                  onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                  placeholder="Career growth, Relocation, etc."
                />
              </div>
            </div>

            <div className="space-y-4 border-t pt-4">
              <h3 className="text-label font-medium text-muted-foreground">Clearance Checklist</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { id: "noticePeriodServed", label: "Notice Period Served" },
                  { id: "idCardReturned", label: "ID Card Returned" },
                  { id: "laptopReturned", label: "Laptop Returned" },
                  { id: "emailRevoked", label: "Email Access Revoked" },
                  { id: "duesCleared", label: "Financial Dues Cleared" },
                  { id: "knowledgeTransfer", label: "Knowledge Transfer Completed" },
                ].map((item) => (
                  <div key={item.id} className="flex items-center space-x-2">
                    <Checkbox
                      id={item.id}
                      checked={formData[item.id as keyof typeof formData] as boolean}
                      onCheckedChange={handleCheckboxChange(item.id as keyof typeof formData)}
                    />
                    <Label htmlFor={item.id} className="cursor-pointer font-normal">
                      {item.label}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Submitting..." : "Submit Clearance"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </PageContainer>
  );
}

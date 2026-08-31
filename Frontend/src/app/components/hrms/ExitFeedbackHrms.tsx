import { useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../ui/card";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Label } from "../ui/label";

export default function ExitFeedbackHrms() {
  const [formData, setFormData] = useState({
    empNo: "",
    employeeName: "",
    workEnvironmentRating: 3,
    managementRating: 3,
    growthRating: 3,
    compensationRating: 3,
    workLifeBalanceRating: 3,
    reasonForLeaving: "",
    improvements: "",
    wouldRecommend: false,
  });

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch("/api/exit/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (!res.ok) throw new Error("Failed to submit exit feedback");

      setMessage({ type: "success", text: "Exit feedback submitted successfully." });
      setFormData({
        empNo: "",
        employeeName: "",
        workEnvironmentRating: 3,
        managementRating: 3,
        growthRating: 3,
        compensationRating: 3,
        workLifeBalanceRating: 3,
        reasonForLeaving: "",
        improvements: "",
        wouldRecommend: false,
      });
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "An error occurred" });
    } finally {
      setLoading(false);
    }
  };

  const RatingInput = ({ label, field }: { label: string; field: keyof typeof formData }) => (
    <div className="space-y-2">
      <Label htmlFor={field} className="block">{label} (1-5)</Label>
      <Input
        id={field}
        type="number"
        min={1}
        max={5}
        required
        value={formData[field] as number}
        onChange={(e) => setFormData({ ...formData, [field]: parseInt(e.target.value) || 3 })}
      />
    </div>
  );

  return (
    <PageContainer title="Exit Feedback" breadcrumbs={[{ label: "HRMS", path: "/hrms/employees" }, { label: "Exit Feedback" }]}>
      <Card className="max-w-2xl mx-auto mt-6">
        <CardHeader>
          <CardTitle>Exit Interview Feedback</CardTitle>
          <CardDescription>Record the employee's feedback during their exit interview.</CardDescription>
        </CardHeader>
        <CardContent>
          {message && (
            <div className={`mb-4 p-3 rounded text-sm ${message.type === "success" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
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
            </div>

            <div className="space-y-4 border-t pt-4">
              <h3 className="font-medium text-sm text-muted-foreground">Ratings</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <RatingInput label="Work Environment" field="workEnvironmentRating" />
                <RatingInput label="Management & Leadership" field="managementRating" />
                <RatingInput label="Career Growth Opportunities" field="growthRating" />
                <RatingInput label="Compensation & Benefits" field="compensationRating" />
                <RatingInput label="Work-Life Balance" field="workLifeBalanceRating" />
              </div>
            </div>

            <div className="space-y-4 border-t pt-4">
              <h3 className="font-medium text-sm text-muted-foreground">Detailed Feedback</h3>
              <div className="space-y-2">
                <Label htmlFor="reasonForLeaving">Primary Reason for Leaving</Label>
                <Input
                  id="reasonForLeaving"
                  required
                  value={formData.reasonForLeaving}
                  onChange={(e) => setFormData({ ...formData, reasonForLeaving: e.target.value })}
                  placeholder="Better opportunity, Relocation, etc."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="improvements">Suggested Improvements</Label>
                <Input
                  id="improvements"
                  value={formData.improvements}
                  onChange={(e) => setFormData({ ...formData, improvements: e.target.value })}
                  placeholder="What could we do better?"
                />
              </div>
              <div className="flex items-center space-x-2 pt-2">
                <Checkbox
                  id="wouldRecommend"
                  checked={formData.wouldRecommend}
                  onCheckedChange={(checked) => setFormData({ ...formData, wouldRecommend: checked as boolean })}
                />
                <Label htmlFor="wouldRecommend" className="cursor-pointer font-normal">
                  Would recommend company to others
                </Label>
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Submitting..." : "Submit Feedback"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </PageContainer>
  );
}

import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Badge } from "../ui/badge";
import PageContainer from "../shell/PageContainer";
import { hrmsApi } from "../../services/hrmsApi";
import { getEmployeeByEmpNo, updateEmployee, EmployeeData } from "../../services/adminApi";

export default function EmployeeEditPage() {
  const { empNo } = useParams<{ empNo: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<Partial<EmployeeData>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!empNo) return;
    getEmployeeByEmpNo(empNo)
      .then((res: any) => {
        setData(res.data || res); // Depending on how request is structured
        setLoading(false);
      })
      .catch((err: any) => {
        setError(err.message || "Failed to load employee");
        setLoading(false);
      });
  }, [empNo]);

  const handleChange = (field: keyof EmployeeData, value: string) => {
    setData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    if (!empNo) return;
    setSaving(true);
    setError(null);
    try {
      await updateEmployee(empNo, data);
      navigate("/hrms/employees");
    } catch (err: any) {
      setError(err.message || "Failed to save employee");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <PageContainer title="Edit Employee"><p>Loading...</p></PageContainer>;
  }

  return (
    <PageContainer title={`Edit Employee: ${empNo}`}>
      <Card>
        <CardHeader>
          <CardTitle>Employee Details <Badge>{(data as any).status || "ACTIVE"}</Badge></CardTitle>
        </CardHeader>
        <CardContent>
          {error && <div className="text-destructive mb-4">{error}</div>}
          <Tabs defaultValue="personal">
            <TabsList className="mb-4">
              <TabsTrigger value="personal">Personal</TabsTrigger>
              <TabsTrigger value="employment">Employment</TabsTrigger>
              <TabsTrigger value="contact">Contact</TabsTrigger>
              <TabsTrigger value="statutory">Statutory</TabsTrigger>
            </TabsList>

            <TabsContent value="personal" className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium">Name</label>
                <Input value={data.name || ""} onChange={(e) => handleChange("name", e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Date of Birth</label>
                <Input type="date" value={data.dateOfBirth?.split("T")[0] || ""} onChange={(e) => handleChange("dateOfBirth", e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Gender</label>
                <Input value={(data as any).gender || ""} onChange={(e) => handleChange("gender" as any, e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Marital Status</label>
                <Input value={data.maritalStatus || ""} onChange={(e) => handleChange("maritalStatus", e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Nationality</label>
                <Input value={data.nationality || ""} onChange={(e) => handleChange("nationality", e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Blood Group</label>
                <Input value={data.bloodGroup || ""} onChange={(e) => handleChange("bloodGroup", e.target.value)} />
              </div>
            </TabsContent>

            <TabsContent value="employment" className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium">EMPNO (Read-only)</label>
                <Input value={data.EMPNO || ""} disabled />
              </div>
              <div>
                <label className="text-sm font-medium">Designation</label>
                <Input value={data.designation || ""} onChange={(e) => handleChange("designation", e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Department</label>
                <Input value={data.department || ""} onChange={(e) => handleChange("department", e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Employment Type</label>
                <Input value={(data as any).employmentType || ""} onChange={(e) => handleChange("employmentType" as any, e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Status</label>
                <Input value={(data as any).status || ""} onChange={(e) => handleChange("status" as any, e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Date of Joining</label>
                <Input type="date" value={(data as any).dateOfJoining?.split("T")[0] || ""} onChange={(e) => handleChange("dateOfJoining" as any, e.target.value)} />
              </div>
            </TabsContent>

            <TabsContent value="contact" className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium">Present Address</label>
                <Input value={data.presentAddress || ""} onChange={(e) => handleChange("presentAddress", e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Permanent Address</label>
                <Input value={data.permanentAddress || ""} onChange={(e) => handleChange("permanentAddress", e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Phone</label>
                <Input value={data.presentMobile || ""} onChange={(e) => handleChange("presentMobile", e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Email</label>
                <Input value={data.presentEmail || ""} onChange={(e) => handleChange("presentEmail", e.target.value)} />
              </div>
              <div className="col-span-2">
                <label className="text-sm font-medium">Emergency Contact</label>
                <Input value={data.emergencyContactPerson || ""} onChange={(e) => handleChange("emergencyContactPerson", e.target.value)} />
              </div>
            </TabsContent>

            <TabsContent value="statutory" className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium">PAN</label>
                <Input value={data.panNo || ""} onChange={(e) => handleChange("panNo", e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Aadhaar</label>
                <Input value={data.aadhaar || ""} onChange={(e) => handleChange("aadhaar", e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Passport No</label>
                <Input value={data.passportNo || ""} onChange={(e) => handleChange("passportNo", e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Driving License</label>
                <Input value={data.licenseNo || ""} onChange={(e) => handleChange("licenseNo", e.target.value)} />
              </div>
            </TabsContent>
          </Tabs>

          <div className="mt-6 flex justify-end">
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </PageContainer>
  );
}

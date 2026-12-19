import { useOfficeShift } from "../../hooks/useOfficeShift";
import { Combobox } from "../ui/combobox";
import { DEFAULT_NATIONALITY, NATIONALITIES } from "../../config/nationalities";
import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { DatePicker } from "../ui/date-picker";
import { Button } from "../ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Badge } from "../ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import PageContainer from "../shell/PageContainer";
import { ManagerSelect } from "./ManagerSelect";
import { usePeople, GENDER_LABEL } from "../../utils/reportingManager";
import { hrmsApi } from "../../services/hrmsApi";
import { getEmployeeByEmpNo, updateEmployee, EmployeeData } from "../../services/adminApi";

export default function EmployeeEditPage() {
  const shift = useOfficeShift();
  const { people } = usePeople();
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
        setError(err.message || "We couldn't load employee just now. Please try again in a moment.");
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
      setError(err.message || "We couldn't save employee just now. Please try again.");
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
          {error && <div className="text-crit text-caption mb-4">{error}</div>}
          <Tabs defaultValue="personal">
            <TabsList className="mb-4">
              <TabsTrigger value="personal">Personal</TabsTrigger>
              <TabsTrigger value="employment">Employment</TabsTrigger>
              <TabsTrigger value="contact">Contact</TabsTrigger>
              <TabsTrigger value="statutory">Statutory</TabsTrigger>
            </TabsList>

            <TabsContent value="personal" className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-label">Name</Label>
                <Input value={data.name || ""} onChange={(e) => handleChange("name", e.target.value)} />
              </div>
              <div>
                <Label className="text-label">Date of Birth</Label>
                <DatePicker value={data.dateOfBirth?.split("T")[0] || null} onChange={(v) => handleChange("dateOfBirth", v ?? "")} className="w-full" />
              </div>
              <div>
                <Label className="text-label">Gender</Label>
                <Choice value={(data as any).gender} options={GENDER_OPTIONS} onChange={(v) => handleChange("gender" as any, v)} />
              </div>
              <div>
                <Label className="text-label">Marital Status</Label>
                <Choice value={data.maritalStatus} options={MARITAL_OPTIONS} onChange={(v) => handleChange("maritalStatus", v)} />
              </div>
              <div>
                <Label className="text-label">Nationality</Label>
                <Combobox value={data.nationality || DEFAULT_NATIONALITY} options={NATIONALITIES} allowCreate onChange={(v) => handleChange("nationality", v)} />
              </div>
              <div>
                <Label className="text-label">Blood Group</Label>
                <Choice value={data.bloodGroup} options={BLOOD_OPTIONS} onChange={(v) => handleChange("bloodGroup", v)} />
              </div>
            </TabsContent>

            <TabsContent value="employment" className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-label">EMPNO (Read-only)</Label>
                <Input value={data.EMPNO || ""} disabled />
              </div>
              <div>
                <Label className="text-label">Designation</Label>
                <Input value={data.designation || ""} onChange={(e) => handleChange("designation", e.target.value)} />
              </div>
              <div>
                <Label className="text-label">Department</Label>
                <Input value={data.department || ""} onChange={(e) => handleChange("department", e.target.value)} />
              </div>
              <div>
                <Label className="text-label">Reporting Manager</Label>
                <ManagerSelect
                  key={empNo}
                  empNo={empNo}
                  department={data.department}
                  level={data.grade}
                  note={(data as any).reportingManagerId ? null : data.reportingManager}
                  value={(data as any).reportingManagerId ?? ""}
                  onChange={(v) => setData((p) => ({ ...p, reportingManagerId: v, ...(v ? {} : { reportingManager: "" }) } as any))}
                  values={((data as any).reportingManagerIds?.length ? (data as any).reportingManagerIds : (data as any).reportingManagerId ? [(data as any).reportingManagerId] : []) as string[]}
                  onChangeMany={(ids) => setData((p) => ({ ...p, reportingManagerIds: ids, reportingManagerId: ids[0] ?? "", ...(ids.length ? {} : { reportingManager: "" }) } as any))}
                  people={people}
                />
              </div>
              <div>
                <Label className="text-label">Employment Type</Label>
                <Input value={(data as any).employmentType || ""} onChange={(e) => handleChange("employmentType" as any, e.target.value)} />
              </div>
              <div>
                <Label className="text-label">Status</Label>
                <Input value={(data as any).status || ""} onChange={(e) => handleChange("status" as any, e.target.value)} />
              </div>
              <div>
                <Label className="text-label">Shift Category / Class</Label>
                <Select
                  value={(data as any).employeeClass || "OFFICE_STAFF"}
                  onValueChange={(val) => handleChange("employeeClass" as any, val)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select shift class" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="OFFICE_STAFF">Office Staff ({shift.start} - {shift.end})</SelectItem>
                    <SelectItem value="OPERATOR">Operator (Day / Night Shifts)</SelectItem>
                    <SelectItem value="HOUSEKEEPING">Housekeeping (08:00 - 16:00)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-label">Date of Joining</Label>
                <DatePicker value={(data as any).dateOfJoining?.split("T")[0] || null} onChange={(v) => handleChange("dateOfJoining" as any, v ?? "")} className="w-full" />
              </div>
            </TabsContent>

            <TabsContent value="contact" className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-label">Present Address</Label>
                <Input value={data.presentAddress || ""} onChange={(e) => handleChange("presentAddress", e.target.value)} />
              </div>
              <div>
                <Label className="text-label">Permanent Address</Label>
                <Input value={data.permanentAddress || ""} onChange={(e) => handleChange("permanentAddress", e.target.value)} />
              </div>
              <div>
                <Label className="text-label">Phone</Label>
                <Input value={data.presentMobile || ""} onChange={(e) => handleChange("presentMobile", e.target.value)} />
              </div>
              <div>
                <Label className="text-label">Email</Label>
                <Input value={data.presentEmail || ""} onChange={(e) => handleChange("presentEmail", e.target.value)} />
              </div>
              <div className="col-span-2">
                <Label className="text-label">Emergency contact name</Label>
                <Input value={data.emergencyContactPerson || ""} onChange={(e) => handleChange("emergencyContactPerson", e.target.value.replace(/[^\p{L} .'’-]/gu, ""))} />
              </div>
            </TabsContent>

            <TabsContent value="statutory" className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-label">PAN</Label>
                <Input value={data.panNo || ""} onChange={(e) => handleChange("panNo", e.target.value)} />
              </div>
              <div>
                <Label className="text-label">Aadhaar</Label>
                <Input value={data.aadhaar || ""} onChange={(e) => handleChange("aadhaar", e.target.value)} />
              </div>
              <div>
                <Label className="text-label">Passport No</Label>
                <Input value={data.passportNo || ""} onChange={(e) => handleChange("passportNo", e.target.value)} />
              </div>
              <div>
                <Label className="text-label">Driving License</Label>
                <Input value={data.licenseNo || ""} onChange={(e) => handleChange("licenseNo", e.target.value)} />
              </div>
            </TabsContent>
          </Tabs>

          <div className="mt-6 flex justify-end">
            <Button write onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </PageContainer>
  );
}

const GENDER_OPTIONS = ["MALE", "FEMALE", "OTHER"];
const MARITAL_OPTIONS = ["Single", "Married", "Divorced", "Widowed"];
const BLOOD_OPTIONS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

/** A fixed list of choices. A stored value that is not in the list stays selectable. */
function Choice({ value, options, onChange }: { value?: string | null; options: string[]; onChange: (v: string) => void }) {
  const list = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
      <SelectContent>
        {list.map((o) => (
          <SelectItem key={o} value={o}>{GENDER_LABEL[o] ?? o}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

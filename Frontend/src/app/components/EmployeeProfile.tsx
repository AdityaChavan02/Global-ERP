import ZstdDocumentLink from './ZstdDocumentLink';
import { useEffect, useState } from "react";
import { useLocation, useParams, useNavigate } from "react-router";
import { ArrowLeft, User, Phone, Calendar, CreditCard, Building, Hash, Mail, ShieldCheck, MapPin, Tag, ExternalLink, FileText } from "lucide-react";
import { getEmployeeByEmpNo, updateEmployee, type EmployeeData } from "../services/adminApi";
import { calculateCTCBreakdown } from "../utils/ctcCalculator";
import { getAllESISubmissions, getAllEPFSubmissions, getAllOnboardingSubmissions } from "../services/formSubmissionApi";
import { getAssetAssignmentByEmployee } from "../services/assetApi";
import ActivityTimeline from "./ActivityTimeline";
import { getCurrentUser, isHr } from "../utils/auth";
const formatValue = (value?: string) => value?.trim() || "Not available";

const initialsFromName = (name?: string) =>
    (name || "Employee")
        .split(/\s+/)
        .filter(Boolean)
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();

function DetailRow({ label, value, icon }: { label: string; value?: string; icon?: React.ReactNode }) {
    return (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
            <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">
                {icon}
                {label}
            </label>
            <div className="col-span-2 text-foreground break-words">{formatValue(value)}</div>
        </div>
    );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div className="bg-card rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold mb-6 pb-3 border-b" style={{ color: "#010073" }}>
                {title}
            </h2>
            <div className="space-y-4">{children}</div>
        </div>
    );
}

export default function EmployeeProfile() {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const chatId = (location.state as { chatId?: number } | null)?.chatId;

    const handleBackToChat = () => {
        if (chatId) {
            navigate("/chat", { state: { restoreChatId: chatId } });
            return;
        }

        if (window.history.length > 1) {
            navigate(-1);
            return;
        }
        navigate("/chat");
    };
    const [employee, setEmployee] = useState<EmployeeData | null>(null);
    const [esiData, setEsiData] = useState<any>(null);
    const [epfData, setEpfData] = useState<any>(null);
    const [assetAssignment, setAssetAssignment] = useState<any>(null);
    const [assetLoading, setAssetLoading] = useState(true);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;

        const loadEmployee = async () => {
            if (!id) {
                setError("Missing employee number in the URL.");
                setLoading(false);
                return;
            }

            try {
                setLoading(true);
                setError(null);
                const data = await getEmployeeByEmpNo(id);
                if (active) {
                    setEmployee(data);
                    // fetch ESI and EPF submissions matching email
                    try {
                        const targetEmail = data.presentEmail || data.email;
                        const [obRes, esiRes, epfRes] = await Promise.all([
                            getAllOnboardingSubmissions(),
                            getAllESISubmissions(),
                            getAllEPFSubmissions()
                        ]);

                        let candidateId = "";
                        if (obRes?.success) {
                            // Find the candidate's onboarding submission to get their original candidateId
                            const matchedOb = obRes.data.find((s: any) => s.email === targetEmail);
                            if (matchedOb) candidateId = matchedOb.id;
                        }

                        if (esiRes?.success && candidateId) {
                            const matchedEsi = esiRes.data.find((s: any) => s.candidateId === candidateId);
                            if (matchedEsi) setEsiData(matchedEsi);
                        }
                        if (epfRes?.success && candidateId) {
                            const matchedEpf = epfRes.data.find((s: any) => s.candidateId === candidateId);
                            if (matchedEpf) setEpfData(matchedEpf);
                        }

                        try {
                            const assetData = await getAssetAssignmentByEmployee(id);
                            if (active) {
                                setAssetAssignment(assetData);
                            }
                        } catch (assetError) {
                            console.error("Error fetching asset assignment", assetError);
                            if (active) {
                                setAssetAssignment(null);
                            }
                        } finally {
                            if (active) {
                                setAssetLoading(false);
                            }
                        }
                    } catch (e) {
                        console.error("Error fetching form submissions", e);
                        if (active) {
                            setAssetLoading(false);
                        }
                    }
                }
            } catch (err: any) {
                if (active) {
                    setError(err?.message || "Employee profile could not be loaded.");
                    setEmployee(null);
                    setAssetLoading(false);
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        };

        void loadEmployee();

        return () => {
            active = false;
        };
    }, [id]);

    const photoUrl = employee?.photoDataUrl || null;
    const employeeName = employee?.name || "Employee";
    const employeeNumber = employee?.EMPNO || id || "—";
    const employeeDepartment = employee?.department || "Not available";
    const employeeDesignation = employee?.designation || "Employee";

    // ESI and EPF derived data
    const uanValue = employee?.uanNo || epfData?.formData?.uan || "Not available";
    const bankAccountStr = epfData?.formData?.bankAccount || "Not available";
    const esiNoValue = esiData?.formData?.insuranceNo || esiData?.formData?.esiNo || "Not available";
    const [isEditing, setIsEditing] = useState(false);
    const [form, setForm] = useState<Partial<EmployeeData>>({});
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const canManageEmployee = isHr(getCurrentUser());
    if (loading) {
        return (
            <div className="min-h-screen bg-muted flex items-center justify-center p-4">
                <div className="bg-card rounded-lg shadow-md p-8 max-w-md w-full text-center">
                    <h2 className="text-2xl font-semibold mb-4" style={{ color: "#010073" }}>Loading employee profile</h2>
                    <p className="text-muted-foreground">Fetching master employee data from the backend.</p>
                </div>
            </div>
        );
    }

    if (error || !employee) {
        return (
            <div className="min-h-screen bg-muted flex items-center justify-center p-4">
                <div className="bg-card rounded-lg shadow-md p-8 max-w-md w-full text-center">
                    <h2 className="text-2xl font-semibold mb-4" style={{ color: "#010073" }}>Employee Not Found</h2>
                    <p className="text-muted-foreground mb-6">{error || "The employee profile you're looking for doesn't exist."}</p>
                    <button
                        onClick={handleBackToChat}
                        className="px-6 py-2 rounded-lg text-primary-foreground transition-colors"
                        style={{ backgroundColor: "#010073" }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#000055")}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#010073")}
                    >
                        Back to Chat
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-muted">
            <div className="shadow-sm" style={{ backgroundColor: "#010073" }}>
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
                    <div className="flex items-center justify-between gap-4">
                        <button
                            onClick={handleBackToChat}
                            className="flex items-center gap-2 text-primary-foreground hover:text-muted-foreground/50 transition-colors"
                        >
                            <ArrowLeft size={20} />
                            <span>Back to Chat</span>
                        </button>
                        <div className="flex items-center gap-3 text-primary-foreground font-semibold">
                            <div className="flex items-center gap-4">
                                <div>Employee Profile</div>
                                {(employee?.createdBy || employee?.updatedBy) && (
                                    <div className="text-xs font-normal text-blue-200 hidden md:block border-l border-blue-400 pl-4 ml-2">
                                        {employee.createdBy && <div>Created by: {employee.createdBy}</div>}
                                        {employee.updatedBy && <div>Last updated by: {employee.updatedBy}</div>}
                                    </div>
                                )}
                                {canManageEmployee && !isEditing ? (
                                    <button
                                        onClick={() => {
                                            setForm({
                                                name: employee?.name,
                                                designation: employee?.designation,
                                                department: employee?.department,
                                                email: employee?.email,
                                                presentMobile: employee?.presentMobile,
                                                emergencyContactPerson: employee?.emergencyContactPerson,
                                                emergencyMobile: employee?.emergencyMobile,
                                                bankName: employee?.bankName,
                                                accountNumber: employee?.accountNumber,
                                                uanNo: employee?.uanNo,
                                                insuranceNo: employee?.insuranceNo,
                                                presentAddress: employee?.presentAddress,
                                            });
                                            setSaveError(null);
                                            setIsEditing(true);
                                        }}
                                        className="ml-2 px-3 py-1 bg-card text-sm rounded-md text-foreground"
                                    >
                                        Edit
                                    </button>
                                ) : canManageEmployee && isEditing ? (
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={async () => {
                                                if (!employee) return;
                                                setSaving(true);
                                                setSaveError(null);
                                                try {
                                                    const payload: Partial<EmployeeData> = { ...form };
                                                    const res = await updateEmployee(employee.EMPNO, payload);
                                                    setEmployee(res.employee);
                                                    setIsEditing(false);
                                                } catch (err: any) {
                                                    setSaveError(err?.message || "Failed to save changes.");
                                                } finally {
                                                    setSaving(false);
                                                }
                                            }}
                                            disabled={saving}
                                            className="ml-2 px-3 py-1 bg-card text-sm rounded-md text-foreground"
                                        >
                                            {saving ? "Saving..." : "Save"}
                                        </button>
                                        <button
                                            onClick={() => {
                                                setIsEditing(false);
                                                setSaveError(null);
                                                setForm({});
                                            }}
                                            className="ml-1 px-3 py-1 bg-transparent border border-card text-sm rounded-md text-primary-foreground"
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                ) : null}
                            </div>
                            {saveError && (
                                <div className="mt-2 text-sm text-red-600">
                                    {saveError}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
                <div className="bg-card rounded-lg shadow-md p-6">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                        <div className="flex items-center gap-4">
                            <div className="w-20 h-20 rounded-full overflow-hidden flex items-center justify-center text-primary-foreground text-2xl font-semibold shrink-0" style={{ backgroundColor: "#010073" }}>
                                {photoUrl ? (
                                    <img src={photoUrl} alt={employeeName} className="w-full h-full object-cover" />
                                ) : (
                                    initialsFromName(employeeName)
                                )}
                            </div>
                            <div>
                                {isEditing ? (
                                    <div>
                                        <h1 className="text-3xl font-semibold mb-1" style={{ color: "#010073" }}>{form.name || employeeName}</h1>
                                        <p className="text-lg text-muted-foreground">{form.designation || employeeDesignation}</p>
                                    </div>
                                ) : (
                                    <>
                                        <h1 className="text-3xl font-semibold mb-1" style={{ color: "#010073" }}>{employeeName}</h1>
                                        <p className="text-lg text-muted-foreground">{employeeDesignation}</p>
                                    </>
                                )}
                                <div className="flex flex-wrap items-center gap-2 mt-2">
                                    <span className="px-3 py-1 rounded-full text-sm text-primary-foreground" style={{ backgroundColor: "#0dc74b" }}>
                                        Active
                                    </span>
                                    <span className="px-3 py-1 rounded-full text-sm bg-muted text-foreground">
                                        {employeeDepartment}
                                    </span>
                                    <span className="text-sm text-muted-foreground">EMP-{employeeNumber}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>



                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <Section title="Personal Information">
                        {isEditing ? (
                            <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<User size={16} />}Full Name</label>
                                    <div className="col-span-2"><input value={form.name || ""} onChange={e => setForm(s => ({ ...s, name: e.target.value }))} className="w-full p-2 border rounded" /></div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<Hash size={16} />}Employee No.</label>
                                    <div className="col-span-2 text-foreground">{employee.EMPNO}</div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<Building size={16} />}Department</label>
                                    <div className="col-span-2"><input value={form.department || ""} onChange={e => setForm(s => ({ ...s, department: e.target.value }))} className="w-full p-2 border rounded" /></div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<ShieldCheck size={16} />}Designation</label>
                                    <div className="col-span-2"><input value={form.designation || ""} onChange={e => setForm(s => ({ ...s, designation: e.target.value }))} className="w-full p-2 border rounded" /></div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<Calendar size={16} />}Date of Birth</label>
                                    <div className="col-span-2"><input value={form.dateOfBirth || employee.dateOfBirth || ""} onChange={e => setForm(s => ({ ...s, dateOfBirth: e.target.value }))} className="w-full p-2 border rounded" /></div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<Mail size={16} />}Email</label>
                                    <div className="col-span-2"><input value={form.email || employee.email || ""} onChange={e => setForm(s => ({ ...s, email: e.target.value }))} className="w-full p-2 border rounded" /></div>
                                </div>
                            </div>
                        ) : (
                            <>
                                <DetailRow label="Full Name" value={employee.name} icon={<User size={16} />} />
                                <DetailRow label="Employee No." value={employee.EMPNO} icon={<Hash size={16} />} />
                                <DetailRow label="Department" value={employee.department} icon={<Building size={16} />} />
                                <DetailRow label="Designation" value={employee.designation} icon={<ShieldCheck size={16} />} />
                                <DetailRow label="Date of Birth" value={employee.dateOfBirth} icon={<Calendar size={16} />} />
                                <DetailRow label="Email" value={employee.email} icon={<Mail size={16} />} />
                            </>
                        )}
                    </Section>

                    <Section title="Emergency Contact">
                        {isEditing ? (
                            <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<Phone size={16} />}Contact Person</label>
                                    <div className="col-span-2"><input value={form.emergencyContactPerson || ""} onChange={e => setForm(s => ({ ...s, emergencyContactPerson: e.target.value }))} className="w-full p-2 border rounded" /></div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<Phone size={16} />}Mobile No.</label>
                                    <div className="col-span-2"><input value={form.emergencyMobile || employee.emergencyMobile || ""} onChange={e => setForm(s => ({ ...s, emergencyMobile: e.target.value }))} className="w-full p-2 border rounded" /></div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<MapPin size={16} />}Address</label>
                                    <div className="col-span-2"><input value={form.emergencyAddress || employee.emergencyAddress || ""} onChange={e => setForm(s => ({ ...s, emergencyAddress: e.target.value }))} className="w-full p-2 border rounded" /></div>
                                </div>
                            </div>
                        ) : (
                            <>
                                <DetailRow label="Contact Person" value={employee.emergencyContactPerson} icon={<Phone size={16} />} />
                                <DetailRow label="Mobile No." value={employee.emergencyMobile} icon={<Phone size={16} />} />
                                <DetailRow label="Address" value={employee.emergencyAddress} icon={<MapPin size={16} />} />
                            </>
                        )}
                    </Section>

                    <Section title="Bank Details">
                        {isEditing ? (
                            <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<Building size={16} />}Bank Name</label>
                                    <div className="col-span-2"><input value={form.bankName || ""} onChange={e => setForm(s => ({ ...s, bankName: e.target.value }))} className="w-full p-2 border rounded" /></div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">Branch</label>
                                    <div className="col-span-2"><input value={(form as any).bankBranch || (employee as any).bankBranch || ""} onChange={e => setForm(s => ({ ...(s as any), bankBranch: e.target.value }))} className="w-full p-2 border rounded" /></div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">IFSC</label>
                                    <div className="col-span-2"><input value={form.ifscCode || employee.ifscCode || ""} onChange={e => setForm(s => ({ ...s, ifscCode: e.target.value }))} className="w-full p-2 border rounded" /></div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<CreditCard size={16} />}Account Number</label>
                                    <div className="col-span-2"><input value={form.accountNumber || employee.accountNumber || ""} onChange={e => setForm(s => ({ ...s, accountNumber: e.target.value }))} className="w-full p-2 border rounded" /></div>
                                </div>
                            </div>
                        ) : (
                            <>
                                <DetailRow label="Bank Name" value={employee.bankName || "See Account Details"} icon={<Building size={16} />} />
                                <DetailRow label="Branch" value={(employee as any).bankBranch || "Not available"} />
                                <DetailRow label="IFSC" value={employee.ifscCode || "Not available"} />
                                <DetailRow label="Account Number" value={employee.accountNumber || bankAccountStr} icon={<CreditCard size={16} />} />
                            </>
                        )}
                    </Section>

                    <Section title="Insurance Details">
                        {isEditing ? (
                            <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<ShieldCheck size={16} />}ESI No.</label>
                                    <div className="col-span-2"><input value={(form as any).esiNo || esiNoValue || ""} onChange={e => setForm(s => ({ ...(s as any), esiNo: e.target.value }))} className="w-full p-2 border rounded" /></div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<Hash size={16} />}UAN Number</label>
                                    <div className="col-span-2"><input value={form.uanNo || employee.uanNo || ""} onChange={e => setForm(s => ({ ...s, uanNo: e.target.value }))} className="w-full p-2 border rounded" /></div>
                                </div>
                            </div>
                        ) : (
                            <>
                                <DetailRow label="ESI No." value={esiNoValue} icon={<ShieldCheck size={16} />} />
                                <DetailRow label="UAN Number" value={uanValue} icon={<Hash size={16} />} />
                            </>
                        )}
                        <div className="rounded-lg border border-dashed border-border bg-muted p-4 text-sm text-muted-foreground">
                            ESI and UAN details are displayed if available from master record or ESI/EPF submission. Medical insurance number can be added later.
                        </div>
                    </Section>

                    <Section title="Salary & CTC Breakdown">
                        {(() => {
                            const ctcVal = Number(employee.ctcPA || 0);
                            const breakdown = employee.ctcBreakdown || calculateCTCBreakdown(ctcVal);
                            const m = breakdown.monthlyBreakdown || {};

                            return (
                                <div className="space-y-4">
                                    <DetailRow label="Annual CTC PA" value={employee.ctcPA ? `₹${Number(employee.ctcPA).toLocaleString('en-IN')}` : "Not set"} icon={<CreditCard size={16} />} />
                                    <DetailRow label="Gross Monthly Salary" value={ctcVal ? `₹${Math.round(m.grossSalary || 0).toLocaleString('en-IN')}` : "Not available"} />
                                    <DetailRow label="Net Monthly Take-Home" value={ctcVal ? `₹${Math.round(m.netSalary || 0).toLocaleString('en-IN')}` : "Not available"} />
                                    {ctcVal > 0 && (
                                        <div className="mt-3 p-3 bg-muted border rounded-lg text-xs space-y-1.5">
                                            <div className="font-bold text-foreground border-b pb-1">Monthly Earnings & Deductions:</div>
                                            <div className="flex justify-between"><span>Basic Salary:</span><span className="font-semibold">₹{Math.round(m.basicSalary || 0).toLocaleString('en-IN')}</span></div>
                                            <div className="flex justify-between"><span>HRA:</span><span className="font-semibold">₹{Math.round(m.hra || 0).toLocaleString('en-IN')}</span></div>
                                            <div className="flex justify-between"><span>Allowances (Flexi/Conveyance/Med):</span><span className="font-semibold">₹{Math.round((m.conveyanceAllowance || 0) + (m.medicalAllowance || 0) + (m.flexiAllowance || 0)).toLocaleString('en-IN')}</span></div>
                                            <div className="flex justify-between text-red-700"><span>Employee PF & PT Deductions:</span><span className="font-semibold">₹{Math.round((m.pf || 0) + (m.pt || 0) + (m.esi || 0)).toLocaleString('en-IN')}</span></div>
                                        </div>
                                    )}
                                </div>
                            );
                        })()}
                    </Section>
                </div>

                <Section title="Uploaded Documents">
                    {employee.documents ? (
                        <div className="space-y-3">
                            {employee.documents.aadharUrl && (
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">
                                        <FileText size={16} />Aadhar Card
                                    </label>
                                    <div className="col-span-2">
                                        <ZstdDocumentLink url={employee.documents.aadharUrl} className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-800 font-medium">
                                            <ExternalLink size={14} /> View Document
                                        </ZstdDocumentLink>
                                    </div>
                                </div>
                            )}
                            {employee.documents.panUrl && (
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">
                                        <FileText size={16} />PAN Card
                                    </label>
                                    <div className="col-span-2">
                                        <ZstdDocumentLink url={employee.documents.panUrl} className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-800 font-medium">
                                            <ExternalLink size={14} /> View Document
                                        </ZstdDocumentLink>
                                    </div>
                                </div>
                            )}
                            {employee.documents.medicalInsuranceUrl && (
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">
                                        <FileText size={16} />Medical Insurance
                                    </label>
                                    <div className="col-span-2">
                                        <ZstdDocumentLink url={employee.documents.medicalInsuranceUrl} className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-800 font-medium">
                                            <ExternalLink size={14} /> View Document
                                        </ZstdDocumentLink>
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground">No documents uploaded yet.</p>
                    )}
                </Section>

                <Section title="Assigned Assets">
                    {assetLoading ? (
                        <p className="text-sm text-muted-foreground">Loading assigned assets...</p>
                    ) : assetAssignment?.assets?.length ? (
                        <div className="space-y-4 mt-4">
                            {assetAssignment.assets.map((asset: any) => (
                                <div key={asset.id} className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<Tag size={16} />}Asset Name</label>
                                    <div className="col-span-2 text-foreground break-words">{formatValue(asset.assetName)}</div>

                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<Hash size={16} />}Asset ID</label>
                                    <div className="col-span-2 text-foreground break-words">{formatValue(asset.assetId)}</div>

                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<Tag size={16} />}Serial / Model</label>
                                    <div className="col-span-2 text-foreground break-words">{formatValue(asset.serialNumber || asset.modelName)}</div>

                                    <label className="text-sm font-medium text-muted-foreground col-span-1 flex items-center gap-2">{<Calendar size={16} />}Assigned On</label>
                                    <div className="col-span-2 text-foreground break-words">{formatValue(asset.dateAssigned || asset.submittedAt)}</div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground">No assets assigned.</p>
                    )}
                </Section>

                <ActivityTimeline recordId={employee.EMPNO} />

                {/* Profile Snapshot removed per UX request */}
            </div>
        </div>
    );
}

import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router";
import { ArrowLeft, User, Phone, Calendar, CreditCard, Building, Hash, Mail, ShieldCheck, MapPin } from "lucide-react";
import { getEmployeeByEmpNo, type EmployeeData } from "../services/adminApi";
import { getAllESISubmissions, getAllEPFSubmissions, getAllOnboardingSubmissions } from "../services/formSubmissionApi";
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
            <label className="text-sm font-medium text-gray-600 col-span-1 flex items-center gap-2">
                {icon}
                {label}
            </label>
            <div className="col-span-2 text-gray-900 break-words">{formatValue(value)}</div>
        </div>
    );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div className="bg-white rounded-lg shadow-md p-6">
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
    const [employee, setEmployee] = useState<EmployeeData | null>(null);
    const [esiData, setEsiData] = useState<any>(null);
    const [epfData, setEpfData] = useState<any>(null);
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
                    } catch (e) {
                        console.error("Error fetching form submissions", e);
                    }
                }
            } catch (err: any) {
                if (active) {
                    setError(err?.message || "Employee profile could not be loaded.");
                    setEmployee(null);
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
    const insuranceValue = employee?.insuranceNo || esiData?.formData?.insuranceNo || "Not available";
    const esiNoValue = esiData?.formData?.insuranceNo || esiData?.formData?.esiNo || "Not available";
    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-lg shadow-md p-8 max-w-md w-full text-center">
                    <h2 className="text-2xl font-semibold mb-4" style={{ color: "#010073" }}>Loading employee profile</h2>
                    <p className="text-gray-600">Fetching master employee data from the backend.</p>
                </div>
            </div>
        );
    }

    if (error || !employee) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-lg shadow-md p-8 max-w-md w-full text-center">
                    <h2 className="text-2xl font-semibold mb-4" style={{ color: "#010073" }}>Employee Not Found</h2>
                    <p className="text-gray-600 mb-6">{error || "The employee profile you're looking for doesn't exist."}</p>
                    <button
                        onClick={() => navigate("/admin-dashboard")}
                        className="px-6 py-2 rounded-lg text-white transition-colors"
                        style={{ backgroundColor: "#010073" }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#000055")}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#010073")}
                    >
                        Back to Dashboard
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50">
            <div className="shadow-sm" style={{ backgroundColor: "#010073" }}>
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
                    <div className="flex items-center justify-between gap-4">
                        <button
                            onClick={() => navigate("/admin-dashboard")}
                            className="flex items-center gap-2 text-white hover:text-gray-200 transition-colors"
                        >
                            <ArrowLeft size={20} />
                            <span>Back to Dashboard</span>
                        </button>
                        <div className="flex items-center gap-3 text-white font-semibold">
                            Employee Profile
                        </div>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
                <div className="bg-white rounded-lg shadow-md p-6">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                        <div className="flex items-center gap-4">
                            <div className="w-20 h-20 rounded-full overflow-hidden flex items-center justify-center text-white text-2xl font-semibold shrink-0" style={{ backgroundColor: "#010073" }}>
                                {photoUrl ? (
                                    <img src={photoUrl} alt={employeeName} className="w-full h-full object-cover" />
                                ) : (
                                    initialsFromName(employeeName)
                                )}
                            </div>
                            <div>
                                <h1 className="text-3xl font-semibold mb-1" style={{ color: "#010073" }}>{employeeName}</h1>
                                <p className="text-lg text-gray-600">{employeeDesignation}</p>
                                <div className="flex flex-wrap items-center gap-2 mt-2">
                                    <span className="px-3 py-1 rounded-full text-sm text-white" style={{ backgroundColor: "#0dc74b" }}>
                                        Active
                                    </span>
                                    <span className="px-3 py-1 rounded-full text-sm bg-gray-100 text-gray-700">
                                        {employeeDepartment}
                                    </span>
                                    <span className="text-sm text-gray-500">EMP-{employeeNumber}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <Section title="Personal Information">
                        <DetailRow label="Full Name" value={employee.name} icon={<User size={16} />} />
                        <DetailRow label="Employee No." value={employee.EMPNO} icon={<Hash size={16} />} />
                        <DetailRow label="Department" value={employee.department} icon={<Building size={16} />} />
                        <DetailRow label="Designation" value={employee.designation} icon={<ShieldCheck size={16} />} />
                        <DetailRow label="Date of Birth" value={employee.dateOfBirth} icon={<Calendar size={16} />} />
                        <DetailRow label="Email" value={employee.email} icon={<Mail size={16} />} />
                    </Section>

                    <Section title="Emergency Contact">
                        <DetailRow label="Contact Person" value={employee.emergencyContactPerson} icon={<Phone size={16} />} />
                        <DetailRow label="Mobile No." value={employee.emergencyMobile} icon={<Phone size={16} />} />
                        <DetailRow label="Address" value={employee.emergencyAddress} icon={<MapPin size={16} />} />
                    </Section>

                    <Section title="Bank Details">
                        <DetailRow label="Bank Name" value={employee.bankName || "See Account Details"} icon={<Building size={16} />} />
                        <DetailRow label="Bank A/C & IFSC" value={employee.accountNumber || bankAccountStr} icon={<CreditCard size={16} />} />
                        <DetailRow label="UAN Number" value={uanValue} icon={<Hash size={16} />} />
                    </Section>

                    <Section title="Insurance & ESI Details">
                        <DetailRow label="Insurance No." value={insuranceValue} icon={<ShieldCheck size={16} />} />
                        <DetailRow label="ESI No." value={esiNoValue} icon={<ShieldCheck size={16} />} />
                        <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">
                            Insurance and ESI details are displayed if available from master record or ESI/EPF submission.
                        </div>
                    </Section>
                </div>

                <div className="bg-white rounded-lg shadow-md p-6">
                    <h2 className="text-xl font-semibold mb-4 pb-3 border-b" style={{ color: "#010073" }}>
                        Profile Snapshot
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 text-sm">
                        <div className="rounded-lg bg-gray-50 p-4">
                            <div className="text-gray-500">Photo</div>
                            <div className="mt-2 text-gray-900">{photoUrl ? "Stored in master record" : "Not available"}</div>
                        </div>
                        <div className="rounded-lg bg-gray-50 p-4">
                            <div className="text-gray-500">Current status</div>
                            <div className="mt-2 text-gray-900">Active</div>
                        </div>
                        <div className="rounded-lg bg-gray-50 p-4">
                            <div className="text-gray-500">Employee record</div>
                            <div className="mt-2 text-gray-900">Loaded from backend</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
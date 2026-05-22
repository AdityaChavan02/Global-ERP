import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ArrowLeft, Building, Calendar, Hash, ShieldCheck, User, ClipboardList, Tag, FileText } from "lucide-react";
import { getAssetAssignmentByEmployee } from "../services/assetApi";

interface AssetDetail {
    id: string;
    assetId: string;
    assetName: string;
    assetType?: string | null;
    serialNumber?: string | null;
    dateAssigned: string;
    dateExpires?: string | null;
    description?: string | null;
    condition?: string | null;
    notes?: string | null;
}

interface AssetAssignmentProfileData {
    id: string;
    employeeId: string;
    employeeName: string;
    employeeEmail?: string | null;
    status: string;
    assignedAt: string;
    submittedAt: string;
    updatedAt: string;
    createdAt: string;
    assets: AssetDetail[];
}

const formatDate = (value?: string | null) => {
    if (!value) return "Not available";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleDateString("en-GB");
};

function InfoRow({ label, value, icon }: { label: string; value?: string | null; icon?: React.ReactNode }) {
    return (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 py-2 border-b border-gray-100 last:border-b-0">
            <label className="text-sm font-medium text-gray-600 col-span-1 flex items-center gap-2">
                {icon}
                {label}
            </label>
            <div className="col-span-2 text-gray-900 break-words">{value?.trim() || "Not available"}</div>
        </div>
    );
}

export default function AssetProfile() {
    const { employeeId } = useParams();
    const navigate = useNavigate();
    const [assignment, setAssignment] = useState<AssetAssignmentProfileData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;

        const loadAssignment = async () => {
            if (!employeeId) {
                setError("Missing employee ID in the URL.");
                setLoading(false);
                return;
            }

            try {
                setLoading(true);
                setError(null);
                const data = await getAssetAssignmentByEmployee(employeeId);
                if (active) {
                    if (data) {
                        setAssignment(data as AssetAssignmentProfileData);
                    } else {
                        setError("Asset assignment not found.");
                        setAssignment(null);
                    }
                }
            } catch (err: any) {
                if (active) {
                    setError(err?.message || "Asset profile could not be loaded.");
                    setAssignment(null);
                }
            } finally {
                if (active) setLoading(false);
            }
        };

        void loadAssignment();

        return () => {
            active = false;
        };
    }, [employeeId]);

    const assetCount = useMemo(() => assignment?.assets?.length ?? 0, [assignment]);

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-lg shadow-md p-8 max-w-md w-full text-center">
                    <h2 className="text-2xl font-semibold mb-4" style={{ color: "#010073" }}>Loading asset profile</h2>
                    <p className="text-gray-600">Fetching asset assignment details from the backend.</p>
                </div>
            </div>
        );
    }

    if (error || !assignment) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-lg shadow-md p-8 max-w-md w-full text-center">
                    <h2 className="text-2xl font-semibold mb-4" style={{ color: "#010073" }}>Asset Assignment Not Found</h2>
                    <p className="text-gray-600 mb-6">{error || "The asset profile you're looking for doesn't exist."}</p>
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
                        <div className="flex items-center gap-3 text-white font-semibold">Asset Profile</div>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
                <div className="bg-white rounded-lg shadow-md p-6">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                        <div className="flex items-center gap-4">
                            <div className="w-20 h-20 rounded-full flex items-center justify-center text-white text-2xl font-semibold shrink-0" style={{ backgroundColor: "#010073" }}>
                                {assignment.employeeName
                                    .split(/\s+/)
                                    .filter(Boolean)
                                    .map((part) => part[0])
                                    .join("")
                                    .slice(0, 2)
                                    .toUpperCase()}
                            </div>
                            <div>
                                <h1 className="text-3xl font-semibold mb-1" style={{ color: "#010073" }}>{assignment.employeeName}</h1>
                                <p className="text-lg text-gray-600">Asset assignment profile</p>
                                <div className="flex flex-wrap items-center gap-2 mt-2">
                                    <span className="px-3 py-1 rounded-full text-sm text-white" style={{ backgroundColor: "#0dc74b" }}>
                                        {assignment.status || "Active"}
                                    </span>
                                    <span className="px-3 py-1 rounded-full text-sm bg-gray-100 text-gray-700">
                                        {assignment.employeeId}
                                    </span>
                                    <span className="text-sm text-gray-500">{assetCount} asset{assetCount === 1 ? "" : "s"}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white rounded-lg shadow-md p-6">
                        <h2 className="text-xl font-semibold mb-6 pb-3 border-b" style={{ color: "#010073" }}>Assignment Information</h2>
                        <div className="space-y-1">
                            <InfoRow label="Employee Name" value={assignment.employeeName} icon={<User size={16} />} />
                            <InfoRow label="Employee ID" value={assignment.employeeId} icon={<Hash size={16} />} />
                            <InfoRow label="Email" value={assignment.employeeEmail || undefined} icon={<Building size={16} />} />
                            <InfoRow label="Assignment Status" value={assignment.status} icon={<ShieldCheck size={16} />} />
                            <InfoRow label="Assigned At" value={formatDate(assignment.assignedAt)} icon={<Calendar size={16} />} />
                            <InfoRow label="Submitted At" value={formatDate(assignment.submittedAt)} icon={<Calendar size={16} />} />
                        </div>
                    </div>

                    <div className="bg-white rounded-lg shadow-md p-6">
                        <h2 className="text-xl font-semibold mb-6 pb-3 border-b" style={{ color: "#010073" }}>Profile Snapshot</h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                            <div className="rounded-lg bg-gray-50 p-4">
                                <div className="text-gray-500">Asset count</div>
                                <div className="mt-2 text-gray-900 font-semibold">{assetCount}</div>
                            </div>
                            <div className="rounded-lg bg-gray-50 p-4">
                                <div className="text-gray-500">Latest update</div>
                                <div className="mt-2 text-gray-900 font-semibold">{formatDate(assignment.updatedAt)}</div>
                            </div>
                            <div className="rounded-lg bg-gray-50 p-4">
                                <div className="text-gray-500">Created at</div>
                                <div className="mt-2 text-gray-900 font-semibold">{formatDate(assignment.createdAt)}</div>
                            </div>
                            <div className="rounded-lg bg-gray-50 p-4">
                                <div className="text-gray-500">Profile type</div>
                                <div className="mt-2 text-gray-900 font-semibold">Asset assigned employee</div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg shadow-md p-6">
                    <h2 className="text-xl font-semibold mb-4 pb-3 border-b" style={{ color: "#010073" }}>
                        Assigned Assets
                    </h2>
                    <div className="space-y-4">
                        {assignment.assets.length === 0 ? (
                            <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 p-6 text-sm text-gray-500">
                                No assets assigned to this employee.
                            </div>
                        ) : (
                            assignment.assets.map((asset, index) => (
                                <div key={asset.id} className="rounded-xl border border-gray-200 bg-gray-50 p-5">
                                    <div className="flex items-start justify-between gap-4 mb-4">
                                        <div>
                                            <div className="text-sm font-semibold text-[#010073]">Asset {index + 1}</div>
                                            <div className="text-lg font-semibold text-gray-900 mt-1">{asset.assetName}</div>
                                        </div>
                                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-white border border-gray-200 text-gray-700">
                                            <Tag className="w-3.5 h-3.5" />
                                            {asset.assetType || "Asset"}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                                        <div className="rounded-lg bg-white border border-gray-200 p-4">
                                            <div className="text-gray-500">Asset ID</div>
                                            <div className="mt-1 text-gray-900 font-medium">{asset.assetId || "Not available"}</div>
                                        </div>
                                        <div className="rounded-lg bg-white border border-gray-200 p-4">
                                            <div className="text-gray-500">Serial / Model</div>
                                            <div className="mt-1 text-gray-900 font-medium">{asset.serialNumber || "Not available"}</div>
                                        </div>
                                        <div className="rounded-lg bg-white border border-gray-200 p-4">
                                            <div className="text-gray-500">Date Assigned</div>
                                            <div className="mt-1 text-gray-900 font-medium">{formatDate(asset.dateAssigned)}</div>
                                        </div>
                                        <div className="rounded-lg bg-white border border-gray-200 p-4">
                                            <div className="text-gray-500">Date Expires</div>
                                            <div className="mt-1 text-gray-900 font-medium">{formatDate(asset.dateExpires)}</div>
                                        </div>
                                        <div className="rounded-lg bg-white border border-gray-200 p-4 md:col-span-2">
                                            <div className="text-gray-500">Condition</div>
                                            <div className="mt-1 text-gray-900 font-medium">{asset.condition || "Not available"}</div>
                                        </div>
                                        <div className="rounded-lg bg-white border border-gray-200 p-4 md:col-span-2">
                                            <div className="text-gray-500 flex items-center gap-2">
                                                <FileText size={14} />
                                                Description / Notes
                                            </div>
                                            <div className="mt-1 text-gray-900 whitespace-pre-wrap">
                                                {asset.description || asset.notes || "Not available"}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
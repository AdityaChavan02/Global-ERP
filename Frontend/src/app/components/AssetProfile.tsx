import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ArrowLeft, Building, Calendar, Hash, ShieldCheck, User, ClipboardList, Tag, FileText } from "lucide-react";
import { getAssetAssignmentByEmployee } from "../services/assetApi";

interface SoftwareRequirement {
    selected: boolean;
    productKey?: string;
    expiryDate?: string;
}

interface AssetDetail {
    id: string;
    assetId: string;
    assetName: string;
    assetType?: string | null;
    serialNumber?: string | null;
    modelName?: string | null;
    dateAssigned: string;
    dateExpires?: string | null;
    warrantyDate?: string | null;
    description?: string | null;
    condition?: string | null;
    notes?: string | null;
    software?: Record<string, SoftwareRequirement> | null;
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

const softwareLabels: Record<string, string> = {
    msOffice: "MS Office",
    zwcad: "ZWCAD",
    msp: "MSP",
    revit: "Revit",
};

const parseSoftware = (asset: AssetDetail) => {
    if (asset.software && Object.keys(asset.software).length > 0) {
        return asset.software;
    }

    if (!asset.notes) {
        return null;
    }

    try {
        const parsed = JSON.parse(asset.notes);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            return parsed as Record<string, SoftwareRequirement>;
        }
    } catch {
        return null;
    }

    return null;
};

const hasSelectedSoftware = (software: Record<string, SoftwareRequirement> | null) => {
    return !!software && Object.values(software).some((item) => item?.selected);
};

const getDisplayNotes = (asset: AssetDetail) => {
    const software = parseSoftware(asset);
    if (software) return asset.description || null;
    return asset.description || asset.notes || null;
};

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
                setError("Missing Employee No. in the URL.");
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
            <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/40 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-8 max-w-md w-full text-center">
                    <h2 className="text-2xl font-semibold mb-3" style={{ color: "#010073" }}>Loading asset profile</h2>
                    <p className="text-gray-600">Fetching asset assignment details from the backend.</p>
                </div>
            </div>
        );
    }

    if (error || !assignment) {
        return (
            <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/40 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-8 max-w-md w-full text-center">
                    <h2 className="text-2xl font-semibold mb-3" style={{ color: "#010073" }}>Asset Assignment Not Found</h2>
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
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/40">
            <div className="shadow-sm border-b border-white/20" style={{ backgroundColor: "#010073" }}>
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
                <div className="relative overflow-hidden bg-white rounded-3xl shadow-xl border border-gray-100 p-6 sm:p-8">
                    <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#010073] via-sky-500 to-emerald-400" />
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                        <div className="flex items-center gap-4">
                            <div className="w-20 h-20 rounded-2xl flex items-center justify-center text-white text-2xl font-semibold shrink-0 shadow-lg shadow-[#010073]/20" style={{ backgroundColor: "#010073" }}>
                                {assignment.employeeName
                                    .split(/\s+/)
                                    .filter(Boolean)
                                    .map((part) => part[0])
                                    .join("")
                                    .slice(0, 2)
                                    .toUpperCase()}
                            </div>
                            <div>
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#010073]/10 text-[#010073] text-xs font-semibold mb-3">
                                    <ShieldCheck size={14} />
                                    {assignment.status || "Active"}
                                </div>
                                <h1 className="text-3xl font-semibold text-gray-900">{assignment.employeeName}</h1>
                                <p className="text-lg text-gray-600">Asset assignment profile</p>
                                <div className="flex flex-wrap items-center gap-2 mt-2">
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
                            <InfoRow label="Employee No." value={assignment.employeeId} icon={<Hash size={16} />} />
                            <InfoRow label="Email" value={assignment.employeeEmail || undefined} icon={<Building size={16} />} />
                            <InfoRow label="Assignment Status" value={assignment.status} icon={<ShieldCheck size={16} />} />
                            <InfoRow label="Assigned At" value={formatDate(assignment.assignedAt)} icon={<Calendar size={16} />} />
                            <InfoRow label="Submitted At" value={formatDate(assignment.submittedAt)} icon={<Calendar size={16} />} />
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg shadow-md p-6">
                    <h2 className="text-xl font-semibold mb-4 pb-3 border-b" style={{ color: "#010073" }}>
                        Assigned Assets
                    </h2>
                    <div className="space-y-4">
                        {assignment.assets.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-6 text-sm text-gray-500">
                                No assets assigned to this employee.
                            </div>
                        ) : (
                            assignment.assets.map((asset, index) => (
                                <div key={asset.id} className="rounded-2xl border border-gray-200 bg-gradient-to-br from-white to-slate-50 p-5 shadow-sm">
                                    {(() => {
                                        const software = parseSoftware(asset);
                                        const selectedSoftware = software ? Object.entries(software).filter(([, item]) => item?.selected) : [];

                                        return (
                                            <>
                                                <div className="flex items-start justify-between gap-4 mb-4">
                                                    <div>
                                                        <div className="text-sm font-semibold text-[#010073]">Asset {index + 1}</div>
                                                        <div className="text-lg font-semibold text-gray-900 mt-1">{asset.assetName}</div>
                                                    </div>
                                                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-white border border-gray-200 text-gray-700 shadow-sm">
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
                                                        <div className="mt-1 text-gray-900 font-medium">{asset.serialNumber || asset.modelName || "Not available"}</div>
                                                    </div>
                                                    <div className="rounded-lg bg-white border border-gray-200 p-4">
                                                        <div className="text-gray-500">Date Assigned</div>
                                                        <div className="mt-1 text-gray-900 font-medium">{formatDate(asset.dateAssigned)}</div>
                                                    </div>
                                                    <div className="rounded-lg bg-white border border-gray-200 p-4">
                                                        <div className="text-gray-500">Warranty Date</div>
                                                        <div className="mt-1 text-gray-900 font-medium">{formatDate(asset.warrantyDate || asset.dateExpires)}</div>
                                                    </div>
                                                    <div className="rounded-lg bg-white border border-gray-200 p-4 md:col-span-2">
                                                        <div className="text-gray-500 flex items-center gap-2">
                                                            <FileText size={14} />
                                                            Description / Notes
                                                        </div>
                                                        <div className="mt-1 text-gray-900 whitespace-pre-wrap">
                                                            {getDisplayNotes(asset) || "Not available"}
                                                        </div>
                                                    </div>
                                                </div>

                                                {hasSelectedSoftware(software) && (
                                                    <div className="mt-4 rounded-lg bg-indigo-50/50 border border-indigo-100 p-4">
                                                        <div className="text-[#010073] font-semibold mb-3 flex items-center gap-2">
                                                            <ClipboardList size={16} />
                                                            Assigned Software
                                                        </div>
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                                            {selectedSoftware.map(([key, sw]) => {
                                                                return (
                                                                    <div key={key} className="p-3 bg-white rounded-lg border border-indigo-50 shadow-sm">
                                                                        <div className="font-semibold text-sm text-gray-900">{softwareLabels[key] || key}</div>
                                                                        <div className="text-xs text-gray-600 mt-2">
                                                                            <span className="font-medium">Key:</span> {sw.productKey || "N/A"}
                                                                        </div>
                                                                        <div className="text-xs text-gray-600 mt-1">
                                                                            <span className="font-medium">Expires:</span> {sw.expiryDate ? formatDate(sw.expiryDate) : "N/A"}
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                )}
                                            </>
                                        );
                                    })()}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
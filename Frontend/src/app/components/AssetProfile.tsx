import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ArrowLeft, Building, Calendar, Hash, ShieldCheck, User, Tag, FileText, ClipboardList } from "lucide-react";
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
        <div className="grid grid-cols-1 @md:grid-cols-3 gap-2 @md:gap-3 py-2 border-b border-border last:border-b-0">
            <label className="text-body font-medium text-muted-foreground col-span-1 flex items-center gap-2">
                {icon}
                {label}
            </label>
            <div className="col-span-2 text-foreground break-words">{value?.trim() || "Not available"}</div>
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
                setError("Please add employee No. in the URL to continue.");
                setLoading(false);
                return;
            }

            try {
                setLoading((v) => v);
                setError(null);
                const data = await getAssetAssignmentByEmployee(employeeId);
                if (active) {
                    if (data) {
                        setAssignment(data as AssetAssignmentProfileData);
                    } else {
                        setError("We couldn't find asset assignment. It may have been moved or removed.");
                        setAssignment(null);
                    }
                }
            } catch (err: any) {
                if (active) {
                    setError(err?.message || "We couldn't load asset profile just now. Please try again.");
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
            <div className="min-h-screen bg-gradient-to-br from-muted via-white to-blue-50/40 flex items-center justify-center p-4">
                <div className="bg-card rounded-2xl shadow-xl border border-border p-8 max-w-md w-full text-center">
                    <h2 className="text-page-title font-semibold mb-3" style={{ color: "#010073" }}>Loading asset profile</h2>
                    <p className="text-muted-foreground">Fetching asset assignment details from the backend.</p>
                </div>
            </div>
        );
    }

    if (error || !assignment) {
        return (
            <div className="min-h-screen bg-gradient-to-br from-muted via-white to-blue-50/40 flex items-center justify-center p-4">
                <div className="bg-card rounded-2xl shadow-xl border border-border p-8 max-w-md w-full text-center">
                    <h2 className="text-page-title font-semibold mb-3" style={{ color: "#010073" }}>We couldn't find asset Assignment. It may have been moved or removed.</h2>
                    <p className="text-muted-foreground mb-6">{error || "The asset profile you're looking for doesn't exist."}</p>
                    <button
                        onClick={() => navigate("/admin-dashboard")}
                        className="px-6 py-2 rounded-lg text-primary-foreground transition-colors"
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
        <div className="min-h-screen bg-gradient-to-br from-muted via-white to-blue-50/40">
            <div className="shadow-sm border-b border-card/20" style={{ backgroundColor: "#010073" }}>
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
                    <div className="flex items-center justify-between gap-4">
                        <button
                            onClick={() => navigate("/admin-dashboard")}
                            className="flex items-center gap-2 text-primary-foreground hover:text-muted-foreground/50 transition-colors"
                        >
                            <ArrowLeft className="w-5 h-5" />
                            <span>Back to Dashboard</span>
                        </button>
                        <div className="flex items-center gap-3 text-primary-foreground font-semibold">Asset Profile</div>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
                <div className="relative overflow-hidden bg-card rounded-3xl shadow-xl border border-border p-6 sm:p-8">
                    <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-sky-500 to-emerald-400" />
                    <div className="flex flex-col @3xl:flex-row @3xl:items-center @3xl:justify-between gap-6">
                        <div className="flex items-center gap-4">
                            <div className="w-20 h-20 rounded-2xl flex items-center justify-center text-primary-foreground text-page-title font-semibold shrink-0 shadow-lg shadow-primary/20" style={{ backgroundColor: "#010073" }}>
                                {assignment.employeeName
                                    .split(/\s+/)
                                    .filter(Boolean)
                                    .map((part) => part[0])
                                    .join("")
                                    .slice(0, 2)
                                    .toUpperCase()}
                            </div>
                            <div>
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-caption font-semibold mb-3">
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    {assignment.status || "Active"}
                                </div>
                                <h1 className="text-display font-semibold text-foreground">{assignment.employeeName}</h1>
                                <p className="text-section text-muted-foreground">Asset assignment profile</p>
                                <div className="flex flex-wrap items-center gap-2 mt-2">
                                    <span className="px-3 py-1 rounded-full text-body bg-muted text-foreground">
                                        {assignment.employeeId}
                                    </span>
                                    <span className="text-body text-muted-foreground">{assetCount} asset{assetCount === 1 ? "" : "s"}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 @3xl:grid-cols-2 gap-6">
                    <div className="bg-card rounded-lg shadow-md p-6">
                        <h2 className="text-section font-semibold mb-6 pb-3 border-b" style={{ color: "#010073" }}>Assignment Information</h2>
                        <div className="space-y-1">
                            <InfoRow label="Employee Name" value={assignment.employeeName} icon={<User className="w-4 h-4" />} />
                            <InfoRow label="Employee No." value={assignment.employeeId} icon={<Hash className="w-4 h-4" />} />
                            <InfoRow label="Email" value={assignment.employeeEmail || undefined} icon={<Building className="w-4 h-4" />} />
                            <InfoRow label="Assignment Status" value={assignment.status} icon={<ShieldCheck className="w-4 h-4" />} />
                            <InfoRow label="Assigned At" value={formatDate(assignment.assignedAt)} icon={<Calendar className="w-4 h-4" />} />
                            <InfoRow label="Submitted At" value={formatDate(assignment.submittedAt)} icon={<Calendar className="w-4 h-4" />} />
                        </div>
                    </div>
                </div>

                <div className="bg-card rounded-lg shadow-md p-6">
                    <h2 className="text-section font-semibold mb-4 pb-3 border-b" style={{ color: "#010073" }}>
                        Assigned Assets
                    </h2>
                    <div className="space-y-4">
                        {assignment.assets.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-border bg-muted p-6 text-body text-muted-foreground">
                                No assets assigned to this employee.
                            </div>
                        ) : (
                            assignment.assets.map((asset, index) => (
                                <div key={asset.id} className="rounded-2xl border border-border bg-gradient-to-br from-white to-muted p-5 shadow-sm">
                                    {(() => {
                                        const software = parseSoftware(asset);
                                        const selectedSoftware = software ? Object.entries(software).filter(([, item]) => item?.selected) : [];

                                        return (
                                            <>
                                                <div className="flex items-start justify-between gap-4 mb-4">
                                                    <div>
                                                        <div className="text-body font-semibold text-primary">Asset {index + 1}</div>
                                                        <div className="text-section font-semibold text-foreground mt-1">{asset.assetName}</div>
                                                    </div>
                                                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-caption font-semibold bg-card border border-border text-foreground shadow-sm">
                                                        <Tag className="w-3.5 h-3.5" />
                                                        {asset.assetType || "Asset"}
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4 text-body">
                                                    <div className="rounded-lg bg-card border border-border p-4">
                                                        <div className="text-muted-foreground">Asset ID</div>
                                                        <div className="mt-1 text-foreground font-medium">{asset.assetId || "Not available"}</div>
                                                    </div>
                                                    <div className="rounded-lg bg-card border border-border p-4">
                                                        <div className="text-muted-foreground">Serial / Model</div>
                                                        <div className="mt-1 text-foreground font-medium">{asset.serialNumber || asset.modelName || "Not available"}</div>
                                                    </div>
                                                    <div className="rounded-lg bg-card border border-border p-4">
                                                        <div className="text-muted-foreground">Date Assigned</div>
                                                        <div className="mt-1 text-foreground font-medium">{formatDate(asset.dateAssigned)}</div>
                                                    </div>
                                                    <div className="rounded-lg bg-card border border-border p-4">
                                                        <div className="text-muted-foreground">Warranty Date</div>
                                                        <div className="mt-1 text-foreground font-medium">{formatDate(asset.warrantyDate || asset.dateExpires)}</div>
                                                    </div>
                                                    <div className="rounded-lg bg-card border border-border p-4 @lg:col-span-2">
                                                        <div className="text-muted-foreground flex items-center gap-2">
                                                            <FileText className="w-3.5 h-3.5" />
                                                            Description / Notes
                                                        </div>
                                                        <div className="mt-1 text-foreground whitespace-pre-wrap">
                                                            {getDisplayNotes(asset) || "Not available"}
                                                        </div>
                                                    </div>
                                                </div>

                                                {hasSelectedSoftware(software) && (
                                                    <div className="mt-4 rounded-lg bg-indigo-50/50 border border-indigo-100 p-4">
                                                        <div className="text-primary font-semibold mb-3 flex items-center gap-2">
                                                            <ClipboardList className="w-4 h-4" />
                                                            Assigned Software
                                                        </div>
                                                        <div className="grid grid-cols-1 @md:grid-cols-2 @3xl:grid-cols-4 gap-3">
                                                            {selectedSoftware.map(([key, sw]) => {
                                                                return (
                                                                    <div key={key} className="p-3 bg-card rounded-lg border border-indigo-50 shadow-sm">
                                                                        <div className="font-semibold text-body text-foreground">{softwareLabels[key] || key}</div>
                                                                        <div className="text-caption text-muted-foreground mt-2">
                                                                            <span className="font-medium">Key:</span> {sw.productKey || "N/A"}
                                                                        </div>
                                                                        <div className="text-caption text-muted-foreground mt-1">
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
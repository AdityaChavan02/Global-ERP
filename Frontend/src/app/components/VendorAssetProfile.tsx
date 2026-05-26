import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ArrowLeft, Calendar, ClipboardList, FileText, Hash, ShieldCheck, Tag, Building2, Phone, MapPin } from "lucide-react";
import { getVendorAssetRecordById } from "../services/assetApi";

interface VendorAssetDetail {
    id: string;
    assetType: string;
    assetName: string;
    modelName?: string | null;
    serialNumber?: string | null;
    assetId: string;
    dateAssigned?: string | null;
    dateExpires?: string | null;
    warrantyDate?: string | null;
    maintenanceDate?: string | null;
    description?: string | null;
}

interface VendorAssetProfileData {
    id: string;
    vendorName: string;
    vendorPhone?: string | null;
    vendorAddress?: string | null;
    status: string;
    submittedAt: string;
    updatedAt?: string;
    createdAt?: string;
    assets: VendorAssetDetail[];
}

const formatDate = (value?: string | null) => {
    if (!value) return "Not available";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleDateString("en-GB");
};

const initialsFromName = (name?: string) =>
    (name || "Vendor")
        .split(/\s+/)
        .filter(Boolean)
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();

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

export default function VendorAssetProfile() {
    const { recordId } = useParams();
    const navigate = useNavigate();
    const [record, setRecord] = useState<VendorAssetProfileData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;

        const loadRecord = async () => {
            if (!recordId) {
                setError("Missing vendor record id in the URL.");
                setLoading(false);
                return;
            }

            try {
                setLoading(true);
                setError(null);
                const data = await getVendorAssetRecordById(recordId);
                if (active) {
                    if (data) {
                        setRecord(data as VendorAssetProfileData);
                    } else {
                        setError("Vendor asset record not found.");
                        setRecord(null);
                    }
                }
            } catch (err: any) {
                if (active) {
                    setError(err?.message || "Vendor asset profile could not be loaded.");
                    setRecord(null);
                }
            } finally {
                if (active) setLoading(false);
            }
        };

        void loadRecord();

        return () => {
            active = false;
        };
    }, [recordId]);

    const assetCount = useMemo(() => record?.assets?.length ?? 0, [record]);

    if (loading) {
        return (
            <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/40 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-8 max-w-md w-full text-center">
                    <div className="mx-auto w-12 h-12 rounded-full bg-[#010073]/10 text-[#010073] flex items-center justify-center mb-4">
                        <ClipboardList size={22} />
                    </div>
                    <h2 className="text-2xl font-semibold mb-3" style={{ color: "#010073" }}>Loading vendor profile</h2>
                    <p className="text-gray-600">Fetching vendor asset details from the backend.</p>
                </div>
            </div>
        );
    }

    if (error || !record) {
        return (
            <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/40 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-8 max-w-md w-full text-center">
                    <div className="mx-auto w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mb-4">
                        <FileText size={22} />
                    </div>
                    <h2 className="text-2xl font-semibold mb-3" style={{ color: "#010073" }}>Vendor Asset Profile Not Found</h2>
                    <p className="text-gray-600 mb-6">{error || "The vendor profile you're looking for doesn't exist."}</p>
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
                        <div className="flex items-center gap-3 text-white font-semibold">Vendor Asset Profile</div>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
                <div className="relative overflow-hidden rounded-3xl bg-white border border-gray-100 shadow-xl">
                    <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#010073] via-sky-500 to-emerald-400" />
                    <div className="p-6 sm:p-8">
                        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
                            <div className="flex items-center gap-4">
                                <div className="w-20 h-20 rounded-2xl flex items-center justify-center text-white text-2xl font-semibold shrink-0 shadow-lg shadow-[#010073]/20" style={{ backgroundColor: "#010073" }}>
                                    {initialsFromName(record.vendorName)}
                                </div>
                                <div>
                                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#010073]/10 text-[#010073] text-xs font-semibold mb-3">
                                        <ShieldCheck size={14} />
                                        {record.status || "Active"}
                                    </div>
                                    <h1 className="text-3xl font-semibold text-gray-900">{record.vendorName}</h1>
                                    <p className="text-lg text-gray-600 mt-1">Vendor asset profile</p>
                                    <div className="flex flex-wrap items-center gap-2 mt-4">
                                        <span className="px-3 py-1 rounded-full text-sm bg-gray-100 text-gray-700">{record.id}</span>
                                        <span className="px-3 py-1 rounded-full text-sm bg-emerald-50 text-emerald-700">{assetCount} asset{assetCount === 1 ? "" : "s"}</span>
                                        <span className="px-3 py-1 rounded-full text-sm bg-slate-100 text-slate-700">Submitted {formatDate(record.submittedAt)}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-6">
                        <h2 className="text-xl font-semibold mb-6 pb-3 border-b border-gray-100" style={{ color: "#010073" }}>
                            Vendor Information
                        </h2>
                        <div className="space-y-1">
                            <InfoRow label="Vendor Name" value={record.vendorName} icon={<Building2 size={16} />} />
                            <InfoRow label="Vendor ID" value={record.id} icon={<Hash size={16} />} />
                            <InfoRow label="Contact Phone" value={record.vendorPhone || undefined} icon={<Phone size={16} />} />
                            <InfoRow label="Address" value={record.vendorAddress || undefined} icon={<MapPin size={16} />} />
                            <InfoRow label="Registration Status" value={record.status} icon={<ShieldCheck size={16} />} />
                            <InfoRow label="Submitted At" value={formatDate(record.submittedAt)} icon={<Calendar size={16} />} />
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-6">
                        <h2 className="text-xl font-semibold mb-6 pb-3 border-b border-gray-100" style={{ color: "#010073" }}>
                            Asset Summary
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                                <div className="text-gray-500 text-sm">Total Assets</div>
                                <div className="mt-2 text-3xl font-semibold text-gray-900">{assetCount}</div>
                            </div>
                            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                                <div className="text-gray-500 text-sm">Current Status</div>
                                <div className="mt-2 inline-flex px-3 py-1 rounded-full text-sm font-medium bg-[#010073]/10 text-[#010073]">{record.status}</div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-6">
                    <h2 className="text-xl font-semibold mb-4 pb-3 border-b border-gray-100" style={{ color: "#010073" }}>
                        Assigned Vendor Assets
                    </h2>
                    <div className="space-y-4">
                        {record.assets.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-6 text-sm text-gray-500">
                                No assets assigned to this vendor.
                            </div>
                        ) : (
                            record.assets.map((asset, index) => (
                                <div key={asset.id} className="rounded-2xl border border-gray-200 bg-gradient-to-br from-white to-slate-50 p-5 shadow-sm">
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
                                                Description
                                            </div>
                                            <div className="mt-1 text-gray-900 whitespace-pre-wrap">{asset.description || "Not available"}</div>
                                        </div>
                                        {asset.maintenanceDate && (
                                            <div className="rounded-lg bg-white border border-gray-200 p-4 md:col-span-2">
                                                <div className="text-gray-500">Maintenance Date</div>
                                                <div className="mt-1 text-gray-900 font-medium">{formatDate(asset.maintenanceDate)}</div>
                                            </div>
                                        )}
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
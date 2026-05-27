import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Copy, Eye, Link2, CheckCircle2, XCircle } from "lucide-react";
import { notify } from "./ui/notify";
import {
    getAllExportInquirySubmissions,
    updateExportInquiryStatus,
    sendExportInquiryLinks,
} from "../services/formSubmissionApi";

interface ExportInquirySubmission {
    id: string;
    inquiryId: string;
    vendorName: string;
    companyName?: string | null;
    contactPerson?: string | null;
    email: string;
    phone?: string | null;
    department?: string;
    formData: {
        vendorName?: string;
        companyName?: string;
        contactPerson?: string;
        email?: string;
        phone?: string;
        country?: string;
        notes?: string;
        destinationCharges?: Array<{
            section?: string;
            label: string;
            currency: string;
            rate: string;
            unit: string;
            minimum: string;
        }>;
    };
    status: "Pending" | "Reviewed" | "Rejected";
    submittedAt: string;
}

const formatDate = (value: string) => new Date(value).toLocaleString("en-GB");

export default function ExportInquiryDashboard() {
    const [submissions, setSubmissions] = useState<ExportInquirySubmission[]>([]);
    const [loading, setLoading] = useState(false);
    const [selected, setSelected] = useState<ExportInquirySubmission | null>(null);
    const [generatedInquiryId, setGeneratedInquiryId] = useState("");
    const [generatedLink, setGeneratedLink] = useState("");
    const [copied, setCopied] = useState(false);

    // Email Modal State
    const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
    const [vendorEmails, setVendorEmails] = useState<{ vendorName: string; email: string; inquiryId: string }[]>([
        { vendorName: "", email: "", inquiryId: `exp_${Date.now()}` }
    ]);
    const [sendingEmails, setSendingEmails] = useState(false);

    const loadSubmissions = async () => {
        setLoading(true);
        try {
            const res = await getAllExportInquirySubmissions();
            if (res?.success) {
                setSubmissions(res.data || []);
            }
        } catch (error) {
            console.error("Failed to load export inquiry submissions", error);
            notify.error("Failed to load export inquiry submissions.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadSubmissions();
    }, []);

    const stats = useMemo(() => {
        return {
            pending: submissions.filter((item) => item.status === "Pending").length,
            reviewed: submissions.filter((item) => item.status === "Reviewed").length,
            rejected: submissions.filter((item) => item.status === "Rejected").length,
        };
    }, [submissions]);

    const generateLink = () => {
        const inquiryId = generatedInquiryId.trim() || `exp_${Date.now()}`;
        const link = `${window.location.origin}/export-inquiry-form?inquiryId=${encodeURIComponent(inquiryId)}`;
        setGeneratedInquiryId(inquiryId);
        setGeneratedLink(link);
    };

    const copyLink = async () => {
        if (!generatedLink) return;
        await navigator.clipboard.writeText(generatedLink);
        setCopied(true);
        notify.success("Export inquiry link copied.");
        setTimeout(() => setCopied(false), 2000);
    };

    const updateStatus = async (submissionId: string, status: "Pending" | "Reviewed" | "Rejected") => {
        try {
            await updateExportInquiryStatus(submissionId, status);
            await loadSubmissions();
            notify.success(`Export inquiry marked as ${status.toLowerCase()}.`);
        } catch (error) {
            console.error(error);
            notify.error("Failed to update export inquiry status.");
        }
    };

    const addVendorRow = () => {
        setVendorEmails([...vendorEmails, { vendorName: "", email: "", inquiryId: `exp_${Date.now()}_${vendorEmails.length}` }]);
    };

    const removeVendorRow = (index: number) => {
        const newRows = [...vendorEmails];
        newRows.splice(index, 1);
        setVendorEmails(newRows);
    };

    const updateVendorRow = (index: number, field: keyof typeof vendorEmails[0], value: string) => {
        const newRows = [...vendorEmails];
        newRows[index][field] = value;
        setVendorEmails(newRows);
    };

    const handleSendEmails = async () => {
        // Validate
        const validVendors = vendorEmails.filter(v => v.vendorName.trim() && v.email.trim());
        if (validVendors.length === 0) {
            notify.error("Please add at least one valid vendor name and email.");
            return;
        }

        setSendingEmails(true);
        try {
            // Generate links for each
            const vendorsWithLinks = validVendors.map(v => ({
                ...v,
                link: `${window.location.origin}/export-inquiry-form?inquiryId=${encodeURIComponent(v.inquiryId)}`
            }));

            const result = await sendExportInquiryLinks(vendorsWithLinks);
            if (result.success) {
                notify.success(result.message || "Emails sent successfully!");
                setIsEmailModalOpen(false);
                setVendorEmails([{ vendorName: "", email: "", inquiryId: `exp_${Date.now()}` }]);
            } else {
                notify.error(result.message || "Failed to send some or all emails.");
            }
        } catch (error) {
            console.error("Error sending emails:", error);
            notify.error("An error occurred while sending emails.");
        } finally {
            setSendingEmails(false);
        }
    };

    return (
        <div className="min-h-screen bg-gray-50">
            <div className="shadow-sm" style={{ backgroundColor: "#010073" }}>
                <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
                    <Link to="/chat" className="flex items-center gap-2 text-white transition-colors hover:text-gray-200">
                        <ArrowLeft size={20} />
                        <span>Back to Dashboard</span>
                    </Link>
                    <div className="text-white font-semibold">Export Inquiry Dashboard</div>
                </div>
            </div>

            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
                <div className="grid gap-4 md:grid-cols-3">
                    <div className="rounded-2xl border border-yellow-200 bg-yellow-50 p-4 shadow-sm">
                        <p className="text-xs font-semibold uppercase tracking-wide text-yellow-700">Pending</p>
                        <p className="mt-1 text-3xl font-bold text-yellow-900">{stats.pending}</p>
                    </div>
                    <div className="rounded-2xl border border-green-200 bg-green-50 p-4 shadow-sm">
                        <p className="text-xs font-semibold uppercase tracking-wide text-green-700">Reviewed</p>
                        <p className="mt-1 text-3xl font-bold text-green-900">{stats.reviewed}</p>
                    </div>
                    <div className="rounded-2xl border border-red-200 bg-red-50 p-4 shadow-sm">
                        <p className="text-xs font-semibold uppercase tracking-wide text-red-700">Rejected</p>
                        <p className="mt-1 text-3xl font-bold text-red-900">{stats.rejected}</p>
                    </div>
                </div>

                <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <div className="space-y-1">
                            <h2 className="text-lg font-semibold text-gray-900">Create vendor form link</h2>
                            <p className="text-sm text-gray-500">Generate a shareable export inquiry link and send it to the vendor.</p>
                        </div>
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                            <div>
                                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">Inquiry ID</label>
                                <input
                                    value={generatedInquiryId}
                                    onChange={(e) => setGeneratedInquiryId(e.target.value)}
                                    placeholder="exp_..."
                                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20 sm:w-72"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={generateLink}
                                className="inline-flex items-center gap-2 rounded-xl bg-gray-100 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-200"
                            >
                                <Link2 className="h-4 w-4" />
                                Generate Link
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsEmailModalOpen(true)}
                                className="inline-flex items-center gap-2 rounded-xl bg-[#010073] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#000055]"
                            >
                                Email Vendors
                            </button>
                        </div>
                    </div>

                    {generatedLink && (
                        <div className="mt-4 rounded-2xl border border-blue-100 bg-blue-50 p-4">
                            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Shareable link</p>
                                    <p className="break-all text-sm text-blue-950">{generatedLink}</p>
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={copyLink}
                                        className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50"
                                    >
                                        <Copy className="h-4 w-4" />
                                        {copied ? "Copied" : "Copy"}
                                    </button>
                                    <a
                                        href={generatedLink}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                                    >
                                        <Eye className="h-4 w-4" />
                                        Open
                                    </a>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
                    <div className="border-b border-gray-100 px-6 py-4">
                        <h2 className="text-base font-semibold text-gray-900">Export inquiries</h2>
                        <p className="text-xs text-gray-500">Review vendor submissions and update their status.</p>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-[#010073] text-white">
                                <tr>
                                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Inquiry ID</th>
                                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Vendor</th>
                                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Company</th>
                                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Email</th>
                                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Submitted</th>
                                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Status</th>
                                    <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {loading ? (
                                    <tr>
                                        <td colSpan={7} className="px-4 py-8 text-center text-sm text-gray-500">Loading export inquiries...</td>
                                    </tr>
                                ) : submissions.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="px-4 py-8 text-center text-sm text-gray-500">No export inquiry submissions yet</td>
                                    </tr>
                                ) : (
                                    submissions.map((item) => (
                                        <tr key={item.id} className="hover:bg-gray-50">
                                            <td className="px-4 py-3 font-mono text-xs text-gray-700">{item.inquiryId}</td>
                                            <td className="px-4 py-3 text-gray-900">{item.vendorName}</td>
                                            <td className="px-4 py-3 text-gray-700">{item.companyName || "—"}</td>
                                            <td className="px-4 py-3 text-gray-700">{item.email}</td>
                                            <td className="px-4 py-3 text-gray-700">{formatDate(item.submittedAt)}</td>
                                            <td className="px-4 py-3">
                                                <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${item.status === "Reviewed" ? "border-green-200 bg-green-50 text-green-700" : item.status === "Rejected" ? "border-red-200 bg-red-50 text-red-700" : "border-yellow-200 bg-yellow-50 text-yellow-700"}`}>
                                                    {item.status}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex items-center justify-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelected(item)}
                                                        className="rounded-lg border border-gray-200 p-2 text-gray-700 hover:bg-gray-50"
                                                        title="Review"
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => updateStatus(item.id, "Reviewed")}
                                                        className="rounded-lg border border-green-200 p-2 text-green-700 hover:bg-green-50"
                                                        title="Mark reviewed"
                                                    >
                                                        <CheckCircle2 className="h-4 w-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => updateStatus(item.id, "Rejected")}
                                                        className="rounded-lg border border-red-200 p-2 text-red-700 hover:bg-red-50"
                                                        title="Reject"
                                                    >
                                                        <XCircle className="h-4 w-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {selected && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
                    <div className="max-h-[90vh] w-full max-w-6xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
                        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
                            <div>
                                <h3 className="text-lg font-semibold text-gray-900">Export inquiry review</h3>
                                <p className="text-xs text-gray-500">{selected.vendorName} • {selected.inquiryId}</p>
                            </div>
                            <button type="button" onClick={() => setSelected(null)} className="text-2xl leading-none text-gray-400 hover:text-gray-700">×</button>
                        </div>

                        <div className="space-y-6 p-6">
                            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4 text-sm">
                                <div><span className="font-semibold text-gray-500">Vendor:</span> <span className="text-gray-900">{selected.vendorName}</span></div>
                                <div><span className="font-semibold text-gray-500">Company:</span> <span className="text-gray-900">{selected.companyName || "—"}</span></div>
                                <div><span className="font-semibold text-gray-500">Contact:</span> <span className="text-gray-900">{selected.contactPerson || "—"}</span></div>
                                <div><span className="font-semibold text-gray-500">Email:</span> <span className="text-gray-900">{selected.email}</span></div>
                            </div>

                            <div className="overflow-hidden rounded-2xl border border-gray-200">
                                <table className="w-full text-sm">
                                    <thead className="bg-gray-50 text-gray-700">
                                        <tr>
                                            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Charge</th>
                                            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Currency</th>
                                            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Rate</th>
                                            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Unit</th>
                                            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Minimum</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {selected.formData.destinationCharges?.map((row, index) => (
                                            <tr key={`${row.label}-${index}`}>
                                                <td className="px-4 py-3 font-medium text-gray-900">{row.label}</td>
                                                <td className="px-4 py-3 text-gray-700">{row.currency}</td>
                                                <td className="px-4 py-3 text-gray-700">{row.rate || "—"}</td>
                                                <td className="px-4 py-3 text-gray-700">{row.unit || "—"}</td>
                                                <td className="px-4 py-3 text-gray-700">{row.minimum || "—"}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div className="flex items-center justify-end gap-2">
                                <button type="button" onClick={() => updateStatus(selected.id, "Rejected")} className="rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">
                                    Reject
                                </button>
                                <button type="button" onClick={() => updateStatus(selected.id, "Reviewed")} className="rounded-xl bg-[#010073] px-4 py-2 text-sm font-semibold text-white hover:bg-[#000055]">
                                    Mark Reviewed
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {isEmailModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
                    <div className="w-full max-w-3xl rounded-3xl bg-white shadow-2xl overflow-hidden">
                        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-6 py-4">
                            <div>
                                <h3 className="text-lg font-semibold text-gray-900">Send Export Inquiry Links</h3>
                                <p className="text-xs text-gray-500">Send automated emails with unique form links to vendors.</p>
                            </div>
                            <button type="button" onClick={() => setIsEmailModalOpen(false)} className="text-2xl leading-none text-gray-400 hover:text-gray-700">×</button>
                        </div>

                        <div className="p-6">
                            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2">
                                {vendorEmails.map((vendor, index) => (
                                    <div key={index} className="flex flex-col sm:flex-row gap-3 items-start sm:items-center bg-gray-50 p-3 rounded-xl border border-gray-100">
                                        <div className="flex-1 w-full">
                                            <label className="mb-1 block text-xs font-semibold text-gray-500">Vendor Name</label>
                                            <input
                                                value={vendor.vendorName}
                                                onChange={(e) => updateVendorRow(index, 'vendorName', e.target.value)}
                                                placeholder="Company XYZ"
                                                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none"
                                            />
                                        </div>
                                        <div className="flex-1 w-full">
                                            <label className="mb-1 block text-xs font-semibold text-gray-500">Email Address</label>
                                            <input
                                                type="email"
                                                value={vendor.email}
                                                onChange={(e) => updateVendorRow(index, 'email', e.target.value)}
                                                placeholder="vendor@example.com"
                                                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none"
                                            />
                                        </div>
                                        {vendorEmails.length > 1 && (
                                            <button 
                                                onClick={() => removeVendorRow(index)}
                                                className="mt-5 rounded-lg border border-red-200 p-2 text-red-500 hover:bg-red-50"
                                                title="Remove vendor"
                                            >
                                                <XCircle className="h-4 w-4" />
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>

                            <div className="mt-4">
                                <button 
                                    onClick={addVendorRow}
                                    className="text-sm font-semibold text-[#010073] hover:text-[#000055] inline-flex items-center gap-1"
                                >
                                    + Add another vendor
                                </button>
                            </div>

                            <div className="mt-6 flex justify-end gap-3 border-t border-gray-100 pt-4">
                                <button
                                    onClick={() => setIsEmailModalOpen(false)}
                                    className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleSendEmails}
                                    disabled={sendingEmails}
                                    className="rounded-xl bg-[#010073] px-6 py-2 text-sm font-semibold text-white hover:bg-[#000055] disabled:opacity-50"
                                >
                                    {sendingEmails ? "Sending..." : "Send Emails"}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}


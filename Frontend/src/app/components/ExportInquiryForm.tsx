import { Fragment, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { CheckCircle2, ArrowLeft, Send } from "lucide-react";
import { notify } from "./ui/notify";
import { submitExportInquiryFormToBackend } from "../services/formSubmissionApi";

interface ChargeRow {
    section?: string;
    label: string;
    currency: string;
    rate: string;
    unit: string;
    minimum: string;
}

const buildInitialRows = (): ChargeRow[] => [
    { section: "DIRECT CUSTOMERS/FORWARDERS", label: "Handling", currency: "USD", rate: "", unit: "Per BL", minimum: "N/A" },
    { label: "Stripping Fee", currency: "USD", rate: "", unit: "per CBM", minimum: "50" },
    { label: "Administration Fee", currency: "USD", rate: "", unit: "per CBM", minimum: "15" },
    { label: "Landing Charge", currency: "USD", rate: "", unit: "Pro Rate based on cargo in the container", minimum: "" },
    { label: "Port Security", currency: "USD", rate: "", unit: "Per CBM", minimum: "10" },
    { label: "Recovery Fee", currency: "USD", rate: "", unit: "per BL", minimum: "N/A" },
    { label: "Agency Fee", currency: "USD", rate: "", unit: "Per CBM", minimum: "24" },
    { section: "PANAMA TRANSSHIPMENT CHARGES:", label: "Handling", currency: "USD", rate: "", unit: "Per BL", minimum: "N/A" },
    { label: "BAF", currency: "USD", rate: "", unit: "Per CBM", minimum: "25" },
    { label: "VGM", currency: "USD", rate: "", unit: "Per BL", minimum: "N/A" },
];

export default function ExportInquiryForm() {
    const [searchParams] = useSearchParams();
    const inquiryId = searchParams.get("inquiryId") || "";
    const [submitted, setSubmitted] = useState(false);
    const [saving, setSaving] = useState(false);
    const [rows, setRows] = useState<ChargeRow[]>(buildInitialRows);
    const [form, setForm] = useState({
        vendorName: "",
        companyName: "",
        contactPerson: "",
        email: "",
        phone: "",
        department: "Export",
        country: "",
        notes: "",
    });

    const canSubmit = useMemo(() => Boolean(inquiryId && form.vendorName.trim() && form.email.trim()), [inquiryId, form.vendorName, form.email]);

    const updateRow = (index: number, field: keyof ChargeRow, value: string) => {
        setRows((prev) => prev.map((row, rowIndex) => (rowIndex === index ? { ...row, [field]: value } : row)));
    };

    const handleSubmit = async () => {
        if (!canSubmit) {
            notify.error("Please fill vendor name and email before submitting.");
            return;
        }

        setSaving(true);
        try {
            await submitExportInquiryFormToBackend(inquiryId, {
                ...form,
                destinationCharges: rows,
            });
            setSubmitted(true);
            notify.success("Export inquiry submitted successfully.");
        } catch (error: any) {
            notify.error(error?.message || "Failed to submit export inquiry.");
        } finally {
            setSaving(false);
        }
    };

    if (!inquiryId) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
                <div className="max-w-md w-full rounded-2xl border border-gray-200 bg-white p-6 shadow-sm text-center">
                    <p className="text-sm font-semibold text-red-600 mb-2">Invalid inquiry link</p>
                    <p className="text-sm text-gray-600">The export inquiry link is missing its inquiryId.</p>
                </div>
            </div>
        );
    }

    if (submitted) {
        return (
            <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 px-4 py-10 sm:px-6 lg:px-8">
                <div className="mx-auto max-w-3xl rounded-3xl border border-emerald-100 bg-white p-8 shadow-xl">
                    <div className="flex items-center gap-3 text-emerald-700">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
                            <CheckCircle2 className="h-6 w-6" />
                        </div>
                        <div>
                            <h1 className="text-xl font-semibold text-gray-900">Export inquiry submitted</h1>
                            <p className="text-sm text-gray-500">Your destination charges have been saved for export review.</p>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 px-4 py-8 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-7xl">
                <div className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#010073]">[Company Name]</p>
                        <h1 className="mt-1 text-2xl font-bold text-gray-900">Export Inquiry Form</h1>
                        <p className="text-sm text-gray-500">Inquiry ID: <span className="font-mono text-gray-700">{inquiryId}</span></p>
                    </div>
                    <button
                        type="button"
                        onClick={() => window.history.back()}
                        className="inline-flex items-center gap-2 rounded-xl border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back
                    </button>
                </div>

                <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
                    <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                        <h2 className="text-sm font-semibold uppercase tracking-wide text-[#010073]">Vendor Details</h2>
                        <p className="mt-1 text-xs text-gray-500">Fill the contact details and submit the destination charges below.</p>

                        <div className="mt-5 space-y-4">
                            <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">Vendor Name</label>
                                <input value={form.vendorName} onChange={(e) => setForm((prev) => ({ ...prev, vendorName: e.target.value }))} className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20" placeholder="Vendor name" />
                            </div>
                            <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">Company Name</label>
                                <input value={form.companyName} onChange={(e) => setForm((prev) => ({ ...prev, companyName: e.target.value }))} className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20" placeholder="Company name" />
                            </div>
                            <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">Contact Person</label>
                                <input value={form.contactPerson} onChange={(e) => setForm((prev) => ({ ...prev, contactPerson: e.target.value }))} className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20" placeholder="Contact person" />
                            </div>
                            <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">Email</label>
                                <input type="email" value={form.email} onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))} className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20" placeholder="vendor@example.com" />
                            </div>
                            <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">Phone</label>
                                <input value={form.phone} onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))} className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20" placeholder="Phone number" />
                            </div>
                            <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">Country</label>
                                <input value={form.country} onChange={(e) => setForm((prev) => ({ ...prev, country: e.target.value }))} className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20" placeholder="Country" />
                            </div>
                            <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">Notes</label>
                                <textarea value={form.notes} onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))} rows={4} className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20" placeholder="Any special notes" />
                            </div>
                        </div>
                    </div>

                    <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
                        <div className="border-b border-gray-100 px-6 py-4">
                            <h2 className="text-base font-semibold text-gray-900">Destination Charges</h2>
                            <p className="text-xs text-gray-500">The left column is fixed; the rest are vendor-entered values.</p>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-[#010073] text-white">
                                    <tr>
                                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Charge</th>
                                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Currency</th>
                                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Rate</th>
                                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Unit</th>
                                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider">Minimum</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {rows.map((row, index) => {
                                        const isSection = Boolean(row.section);
                                        return (
                                            <Fragment key={`${row.section || "row"}-${index}`}>
                                                {isSection && (
                                                    <tr key={`${row.section}-${index}-section`}>
                                                        <td colSpan={5} className="bg-gray-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-gray-700">
                                                            {row.section}
                                                        </td>
                                                    </tr>
                                                )}
                                                <tr className="align-top hover:bg-slate-50/60">
                                                    <td className="px-4 py-3 font-medium text-gray-900">{row.label}</td>
                                                    <td className="px-4 py-3">
                                                        <input value={row.currency} onChange={(e) => updateRow(index, "currency", e.target.value)} className="w-24 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20" />
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <input value={row.rate} onChange={(e) => updateRow(index, "rate", e.target.value)} className="w-full min-w-[120px] rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20" placeholder="Enter rate" />
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <input value={row.unit} onChange={(e) => updateRow(index, "unit", e.target.value)} className="w-full min-w-[220px] rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20" placeholder="Unit" />
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <input value={row.minimum} onChange={(e) => updateRow(index, "minimum", e.target.value)} className="w-28 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20" placeholder="Minimum" />
                                                    </td>
                                                </tr>
                                            </Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        <div className="flex items-center justify-between gap-4 border-t border-gray-100 px-6 py-4">
                            <p className="text-xs text-gray-500">Please verify the pricing matrix carefully before submitting.</p>
                            <button
                                type="button"
                                onClick={handleSubmit}
                                disabled={saving}
                                className="inline-flex items-center gap-2 rounded-xl bg-[#010073] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#000055] disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                <Send className="h-4 w-4" />
                                {saving ? "Submitting..." : "Submit Inquiry"}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

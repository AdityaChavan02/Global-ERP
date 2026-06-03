import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { ArrowLeft, CheckCircle2, Send } from "lucide-react";
import { notify } from "./ui/notify";
import { submitExportInquiryFormToBackend } from "../services/formSubmissionApi";
import {
    buildInitialInquiryResponse,
    getInquiryFormDefinition,
    InquiryFormRenderer,
    inquiryFormDefinitions,
    type InquiryFormResponse,
} from "./exportInquiryForms";
import { computeSharedKeysForPackage, mapSharedToFormColumns } from "./sharedCharges";
import { SharedChargesSection } from "./SharedChargesSection";

const currencyOptions = ["USD", "INR"];

export default function ExportInquiryForm() {
    const [searchParams] = useSearchParams();
    const [inquiryId] = useState(() => searchParams.get("inquiryId") || `exp_${Date.now()}`);
    const [packageId] = useState(() => searchParams.get("packageId") || "");

    const selectedForms = useMemo(() => {
        const ids = (searchParams.get("forms") || "freightCost").split(",").filter(Boolean);
        return ids.map((id) => getInquiryFormDefinition(id)).filter(Boolean) as typeof inquiryFormDefinitions;
    }, [searchParams]);

    const sharedKeys = useMemo(() => {
        return computeSharedKeysForPackage(selectedForms.map((f) => f.id));
    }, [selectedForms]);

    const initialEmail = searchParams.get("email") || "";
    const formStorageKey = `submitted_inquiry_${packageId || inquiryId}_${initialEmail}`;
    const [submitted, setSubmitted] = useState(() => localStorage.getItem(formStorageKey) === "true");
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        vendorName: searchParams.get("vendorName") || "",
        companyName: searchParams.get("companyName") || "",
        contactPerson: "",
        email: searchParams.get("email") || "",
        phone: "",
        department: "Export",
        country: "",
        notes: "",
    });

    const [responses, setResponses] = useState<Record<string, InquiryFormResponse>>(() =>
        Object.fromEntries(selectedForms.map((definition) => [definition.id, buildInitialInquiryResponse(definition)]))
    );

    const [sharedChargeValues, setSharedChargeValues] = useState<Record<string, Record<string, string>>>({});
    const [preferredCurrency, setPreferredCurrency] = useState(() => {
        const currency = (searchParams.get("currency") || "USD").toUpperCase();
        return currencyOptions.includes(currency) ? currency : "USD";
    });
    const [applyCurrencyToAll, setApplyCurrencyToAll] = useState(false);

    const handleSharedChargeChange = (chargeKey: string, column: string, value: string) => {
        setSharedChargeValues((prev) => ({
            ...prev,
            [chargeKey]: {
                ...(prev[chargeKey] || {}),
                [column]: value,
            },
        }));
    };

    const canSubmit = Boolean(inquiryId && form.vendorName.trim() && form.email.trim());

    const updateResponse = (formId: string, response: InquiryFormResponse) => {
        setResponses((prev) => ({ ...prev, [formId]: response }));
    };

    const applyCurrencyToEveryResponse = (currency: string) => {
        setResponses((prev) =>
            Object.fromEntries(
                selectedForms.map((definition) => {
                    const current = prev[definition.id] || buildInitialInquiryResponse(definition);
                    return [
                        definition.id,
                        {
                            ...current,
                            charges: current.charges.map((row, index) =>
                                definition.charges[index]?.columns.includes("currency")
                                    ? { ...row, currency }
                                    : row
                            ),
                        },
                    ];
                })
            )
        );

        setSharedChargeValues((prev) => {
            const next = { ...prev };
            sharedKeys.forEach((chargeKey) => {
                next[chargeKey] = { ...(next[chargeKey] || {}), currency };
            });
            return next;
        });
    };

    const changePreferredCurrency = (currency: string) => {
        setPreferredCurrency(currency);
        if (applyCurrencyToAll) applyCurrencyToEveryResponse(currency);
    };

    const toggleApplyCurrencyToAll = (checked: boolean) => {
        setApplyCurrencyToAll(checked);
        if (checked) applyCurrencyToEveryResponse(preferredCurrency);
    };

    const handleSubmit = async () => {
        if (!canSubmit) {
            notify.error("Please fill vendor name and email before submitting.");
            return;
        }

        setSaving(true);
        try {
            // Merge shared charges back into individual forms before submit
            const mergedResponses: Record<string, InquiryFormResponse> = {};

            for (const definition of selectedForms) {
                const formId = definition.id;
                const originalResponse = responses[formId] || buildInitialInquiryResponse(definition);

                const updatedCharges = originalResponse.charges.map((row, idx) => {
                    const chargeDef = definition.charges[idx];
                    if (chargeDef && chargeDef.chargeKey && sharedKeys.has(chargeDef.chargeKey)) {
                        const sharedVals = sharedChargeValues[chargeDef.chargeKey] || {};
                        const mappedVals = mapSharedToFormColumns(sharedVals, chargeDef.columns);
                        return {
                            ...row,
                            ...mappedVals,
                        };
                    }
                    return row;
                });

                mergedResponses[formId] = {
                    ...originalResponse,
                    charges: updatedCharges,
                    sharedCharges: sharedChargeValues, // for audit/tracking
                };
            }

            const firstForm = selectedForms[0];
            const firstResponse = firstForm ? mergedResponses[firstForm.id] : undefined;

            await submitExportInquiryFormToBackend(inquiryId, {
                ...form,
                packageId: packageId || undefined,
                selectedForms: selectedForms.map((definition) => definition.id),
                inquiryForms: mergedResponses,
                destinationCharges: firstResponse?.charges || [],
            });

            localStorage.setItem(formStorageKey, "true");
            setSubmitted(true);
            notify.success("Export inquiry submitted successfully.");
        } catch (error: any) {
            notify.error(error?.message || "Failed to submit export inquiry.");
        } finally {
            setSaving(false);
        }
    };

    if (submitted) {
        return (
            <div className="min-h-screen bg-gray-50 px-4 py-10 sm:px-6 lg:px-8">
                <div className="mx-auto max-w-3xl rounded-2xl border border-emerald-100 bg-white p-8 shadow-sm">
                    <div className="flex items-center gap-3 text-emerald-700">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
                            <CheckCircle2 className="h-6 w-6" />
                        </div>
                        <div>
                            <h1 className="text-xl font-semibold text-gray-900">A response is already submitted</h1>
                            <p className="text-sm text-gray-500">Thank you. Your quotation forms have been saved for export review.</p>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 px-4 py-8 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-7xl space-y-6">
                <div className="flex items-center justify-between gap-4 rounded-lg border border-gray-200 bg-white px-5 py-4 shadow-sm">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#010073]">[Company Name]</p>
                        <h1 className="mt-1 text-2xl font-bold text-gray-900">Export Inquiry Portal</h1>
                        <p className="text-sm text-gray-500">
                            Inquiry ID: <span className="font-mono text-gray-700">{inquiryId}</span>
                            {packageId && <> / Package: <span className="font-mono text-gray-700">{packageId}</span></>}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => window.history.back()}
                        className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back
                    </button>
                </div>

                <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-col gap-4 border-b border-gray-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
                        <h2 className="text-sm font-semibold uppercase tracking-wide text-[#010073]">Vendor Details</h2>
                        <div className="grid gap-3 sm:grid-cols-[180px_1fr] sm:items-end">
                            <label>
                                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">Currency</span>
                                <select
                                    value={preferredCurrency}
                                    onChange={(event) => changePreferredCurrency(event.target.value)}
                                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20"
                                >
                                    {currencyOptions.map((currency) => (
                                        <option key={currency} value={currency}>{currency}</option>
                                    ))}
                                </select>
                            </label>
                            <label className="flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-900">
                                <input
                                    type="checkbox"
                                    checked={applyCurrencyToAll}
                                    onChange={(event) => toggleApplyCurrencyToAll(event.target.checked)}
                                    className="h-4 w-4 accent-[#010073]"
                                />
                                Apply selected currency to all inquiry forms
                            </label>
                        </div>
                    </div>
                    <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        {[
                            ["Vendor Name", "vendorName"],
                            ["Company Name", "companyName"],
                            ["Contact Person", "contactPerson"],
                            ["Email", "email"],
                            ["Phone", "phone"],
                            ["Country", "country"],
                        ].map(([label, key]) => (
                            <label key={key}>
                                <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
                                <input
                                    value={(form as any)[key]}
                                    onChange={(event) => setForm((prev) => ({ ...prev, [key]: event.target.value }))}
                                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20"
                                />
                            </label>
                        ))}
                        <label className="md:col-span-2">
                            <span className="mb-1 block text-sm font-medium text-gray-700">Notes</span>
                            <textarea
                                value={form.notes}
                                onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
                                rows={3}
                                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20"
                            />
                        </label>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                        {selectedForms.map((definition) => (
                            <span key={definition.id} className="rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
                                {definition.label}
                            </span>
                        ))}
                    </div>
                </section>

                {sharedKeys.size > 0 && (
                    <SharedChargesSection
                        sharedKeys={sharedKeys}
                        selectedForms={selectedForms}
                        values={sharedChargeValues}
                        onChange={handleSharedChargeChange}
                        currencyOptions={currencyOptions}
                    />
                )}

                {selectedForms.map((definition) => (
                    <InquiryFormRenderer
                        key={definition.id}
                        definition={definition}
                        response={responses[definition.id] || buildInitialInquiryResponse(definition)}
                        onChange={(response) => updateResponse(definition.id, response)}
                        sharedKeys={sharedKeys}
                        sharedValues={sharedChargeValues}
                        currencyOptions={currencyOptions}
                    />
                ))}

                <div className="sticky bottom-0 z-30 flex items-center justify-between gap-4 rounded-lg border border-gray-200 bg-white px-6 py-4 shadow-[0_-2px_12px_rgba(0,0,0,0.08)]">
                    <p className="text-xs text-gray-500">Submit all packaged inquiry forms together for export review.</p>
                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={saving}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#010073] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#000055] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        <Send className="h-4 w-4" />
                        {saving ? "Submitting..." : "Submit Inquiry Package"}
                    </button>
                </div>
            </div>
        </div>
    );
}

import { SharedChargeEntry, getSharedChargeEntry } from "./sharedCharges";
import { InquiryFormDefinition } from "./exportInquiryForms";

interface SharedChargesSectionProps {
    sharedKeys: Set<string>;
    selectedForms: InquiryFormDefinition[];
    values: Record<string, Record<string, string>>;
    onChange: (chargeKey: string, column: string, value: string) => void;
    currencyOptions?: string[];
}

export function SharedChargesSection({
    sharedKeys,
    selectedForms,
    values,
    onChange,
    currencyOptions = ["USD", "INR"],
}: SharedChargesSectionProps) {
    if (sharedKeys.size === 0) return null;

    // Get all shared entries that are active in this package
    const activeEntries: SharedChargeEntry[] = [];
    sharedKeys.forEach((key) => {
        const entry = getSharedChargeEntry(key);
        if (entry) activeEntries.push(entry);
    });

    // Helper to get form No badge text (e.g., "FRM-007" from "COMPANY/EXIM/FRM-007")
    const getFormBadgeText = (formId: string) => {
        const form = selectedForms.find((f) => f.id === formId);
        if (!form) return formId;
        return form.formNo.replace("COMPANY/EXIM/", "");
    };

    // Columns union that we support displaying
    const allPossibleCols = [
        { key: "currency", label: "Currency" },
        { key: "unit", label: "Unit" },
        { key: "rate", label: "Rate" },
        { key: "qty", label: "Qty" },
        { key: "amount", label: "Amount" },
        { key: "remarks", label: "Remarks" },
    ];

    return (
        <section className="overflow-hidden rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50/40 to-white shadow-md">
            <div className="border-b border-blue-100 bg-blue-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800 mb-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-500"></span>
                        Unified Charges
                    </span>
                    <h2 className="text-lg font-bold text-gray-900">Shared Charges Registry</h2>
                </div>
                <p className="text-xs text-blue-700 bg-blue-100/50 px-3 py-1.5 rounded-lg max-w-md border border-blue-200/50">
                    Shared charges are entered once here and mirrored into every form that references them.
                </p>
            </div>
            
            <div className="p-5">
                <div className="overflow-x-auto rounded-xl border border-blue-100 bg-white">
                    <table className="w-full text-sm">
                        <thead className="bg-blue-900 text-white">
                            <tr>
                                <th className="min-w-[220px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide">Charge Head</th>
                                <th className="min-w-[150px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide">Applies To</th>
                                {allPossibleCols.map((col) => (
                                    <th key={col.key} className="min-w-[100px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide">{col.label}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-blue-50">
                            {activeEntries.map((entry) => {
                                const activeFormsForCharge = entry.appearsIn.filter((fId) =>
                                    selectedForms.some((f) => f.id === fId)
                                );

                                return (
                                    <tr key={entry.chargeKey} className="hover:bg-blue-50/30 transition-colors duration-150">
                                        <td className="px-4 py-4 font-semibold text-gray-800">
                                            {entry.label}
                                        </td>
                                        <td className="px-4 py-4">
                                            <div className="flex flex-wrap gap-1">
                                                {activeFormsForCharge.map((fId) => {
                                                    const formDef = selectedForms.find((f) => f.id === fId);
                                                    return (
                                                        <span
                                                            key={fId}
                                                            title={formDef?.label}
                                                            className="inline-flex items-center rounded bg-blue-100 px-2 py-0.5 text-2xs font-semibold text-blue-800 border border-blue-200/50 cursor-help"
                                                        >
                                                            {getFormBadgeText(fId)}
                                                        </span>
                                                    );
                                                })}
                                            </div>
                                        </td>
                                        {allPossibleCols.map((col) => {
                                            const isSupported = entry.defaultColumns.includes(col.key);
                                            const val = values[entry.chargeKey]?.[col.key] || "";

                                            return (
                                                <td key={col.key} className="px-3 py-2">
                                                    {isSupported && col.key === "currency" ? (
                                                        <select
                                                            value={val}
                                                            onChange={(event) =>
                                                                onChange(entry.chargeKey, col.key, event.target.value)
                                                            }
                                                            className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm transition-all focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                                                        >
                                                            <option value="">Select</option>
                                                            {currencyOptions.map((currency) => (
                                                                <option key={currency} value={currency}>{currency}</option>
                                                            ))}
                                                        </select>
                                                    ) : isSupported ? (
                                                        <input
                                                            value={val}
                                                            onChange={(event) =>
                                                                onChange(entry.chargeKey, col.key, event.target.value)
                                                            }
                                                            placeholder={col.label}
                                                            className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
                                                        />
                                                    ) : (
                                                        <div className="text-center text-gray-300 font-light select-none">-</div>
                                                    )}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </section>
    );
}

import { Fragment, useEffect } from "react";

export interface InquiryChargeRow {
    section?: string;
    chargeHead: string;
    columns: string[];
    chargeKey?: string;
}

export interface InquiryFormDefinition {
    id: string;
    label: string;
    formNo: string;
    mode: "Air" | "Sea" | "Rail" | "Truck" | "Multi";
    sections: Array<{
        title: string;
        fields: string[];
    }>;
    quoteColumns: string[];
    charges: InquiryChargeRow[];
}

export type InquiryFormResponse = {
    fields: Record<string, string>;
    charges: Array<Record<string, string>>;
    sharedCharges?: Record<string, Record<string, string>>;
};

const title = (text: string) =>
    text
        .toLowerCase()
        .replace(/[^a-z0-9]+(.)/g, (_, chr) => chr.toUpperCase())
        .replace(/^[a-z]/, (chr) => chr.toLowerCase());

const rows = (items: string[], columns: string[], section?: string): InquiryChargeRow[] =>
    items.map((chargeHead, index) => ({ section: index === 0 ? section : undefined, chargeHead, columns }));

const taggedRows = (
    items: string[],
    columns: string[],
    tags: Record<string, string>,
    section?: string
): InquiryChargeRow[] =>
    items.map((chargeHead, index) => ({
        section: index === 0 ? section : undefined,
        chargeHead,
        columns,
        chargeKey: tags[chargeHead]
    }));

export const inquiryFormDefinitions: InquiryFormDefinition[] = [
    {
        id: "freightCost",
        label: "Freight & Cost Inquiry",
        formNo: "COMPANY/EXIM/FRM-003",
        mode: "Sea",
        sections: [
            { title: "Inquiry Details", fields: ["Inquiry Ref No.", "Date", "Inquiry Type", "Freight Mode", "Incoterm", "Validity Required Till"] },
            { title: "Cargo Details", fields: ["Commodity Description", "HS Code", "Total Gross Weight (KG)", "Total Volume (CBM)", "No. of Packages", "Package Type", "Cargo Nature", "DG Class (if applicable)", "Stackable"] },
            { title: "Routing Details", fields: ["Shipment Direction", "Place of Receipt", "Port of Loading", "Port of Discharge", "Place of Delivery", "Preferred Route", "Preferred Shipping Line", "Expected ETD", "Required ETA"] },
            { title: "Forwarder Details", fields: ["Company Name", "Contact Person", "Email", "Phone", "Quote Reference No.", "Rate Validity", "Payment Terms", "Free Days (Demurrage)", "Free Days (Detention)", "Special Conditions / Remarks"] },
        ],
        quoteColumns: ["Currency", "20' GP", "40' GP", "40' HC", "LCL (per CBM/WMT)"],
        charges: taggedRows([
            "Ocean Freight", "BAF (Bunker Adj. Factor)", "CAF (Currency Adj. Factor)", "PSS (Peak Season Surcharge)", "GRI (General Rate Increase)", "THC - Origin", "THC - Destination", "Documentation Fee", "BL Fee", "Container Deposit", "Seal Charges", "VGM", "ISPS Charge", "Port Congestion Surcharge", "War Risk Surcharge", "Piracy Surcharge", "Low Water Surcharge", "Inland Transport (Door to Port)", "Inland Transport (Port to Door)", "Demurrage (per day)", "Detention (per day)", "Insurance (if CIF/CIP)", "Agency Fee", "Other Charges", "TOTAL ESTIMATED FREIGHT COST"
        ], ["currency", "gp20", "gp40", "hc40", "lcl"], {
            "BAF (Bunker Adj. Factor)": "baf_caf",
            "CAF (Currency Adj. Factor)": "baf_caf",
            "THC - Origin": "thc_origin",
            "THC - Destination": "thc_destination",
            "Documentation Fee": "documentation_fee",
            "BL Fee": "bl_fee",
            "Seal Charges": "seal_charges",
            "ISPS Charge": "isps_charges",
            "Inland Transport (Door to Port)": "inland_transport_door_port",
            "Inland Transport (Port to Door)": "inland_transport_port_door",
            "Demurrage (per day)": "demurrage_per_day",
            "Detention (per day)": "detention_per_day"
        }),
    },
    {
        id: "cfs",
        label: "CFS Inquiry",
        formNo: "COMPANY/EXIM/FRM-004",
        mode: "Truck",
        sections: [
            { title: "Inquiry Details", fields: ["Inquiry Ref No.", "Date", "Shipment ID / Reference", "Operation Type", "BE No.", "Shipping Bill No."] },
            { title: "Shipment & Container Details", fields: ["Commodity Description", "Total Gross Weight (KG)", "Total Volume (CBM)", "Container No.", "Type", "Size", "Seal No.", "Status"] },
            { title: "Timelines & Free Days", fields: ["Free Storage Days", "Storage Rate After Free Days (INR/day)", "Free Detention Days", "Detention Rate After Free Days (INR/day)", "Working Hours", "Weekend / Holiday Operations"] },
            { title: "CFS Operator Details", fields: ["CFS Company Name", "CFS Name", "Location", "Contact Person", "Phone", "Quote Reference"] },
        ],
        quoteColumns: ["Unit", "Rate (INR)", "Qty", "Amount (INR)"],
        charges: taggedRows([
            "Stuffing / De-stuffing Charges", "Terminal Handling Charges (THC)", "Storage Charges (per day)", "Gate In / Gate Out Charges", "Weighment / Measurement Charges", "Documentation Charges", "Seal Charges", "Container Cleaning Charges", "Labor Charges", "Lift On / Lift Off (LOLO)", "Ground Rent (per day)", "Vessel Related Charges", "Detention Charges (per day)", "Customs Bond Charges", "Palletization Charges", "Cross-Carting Charges", "Dangerous Cargo Handling Surcharge", "ODC Handling Charges", "Lashing & Securing Charges", "Other Charges", "TOTAL CFS CHARGES (INR)"
        ], ["unit", "rateInr", "qty", "amountInr"], {
            "Documentation Charges": "documentation_fee",
            "Weighment / Measurement Charges": "weighment_charges",
            "Palletization Charges": "palletization_charges",
            "Lashing & Securing Charges": "lashing_securing",
            "Storage Charges (per day)": "storage_charges",
            "Detention Charges (per day)": "detention_per_day"
        }),
    },
    {
        id: "packingLabel",
        label: "Packing & Labelling Inquiry",
        formNo: "COMPANY/EXIM/FRM-006",
        mode: "Multi",
        sections: [
            { title: "Inquiry Details", fields: ["Inquiry Ref No.", "Date", "Shipment Reference", "Service Type", "Export Destination"] },
            { title: "Cargo & Packing Specifications", fields: ["Commodity Description", "Total Quantity", "Unit", "Gross Weight (KG)", "Dimensions (L x W x H)", "Packing Material Required", "ISPM-15 Compliance", "Special Packing Instructions"] },
            { title: "Labelling Specifications", fields: ["Label Type / Format", "Label Size (mm)", "Label Material", "Total No. of Labels", "No. of Labels per Package", "Colors", "Barcode Required", "Country of Origin Marking", "Compliance Marks", "Label Content Details"] },
            { title: "Vendor Details", fields: ["Vendor Name", "Contact Person", "Phone", "GSTIN", "PAN No.", "Lead Time (Days)", "Quote Validity", "UN Packaging Code"] },
        ],
        quoteColumns: ["Unit", "Rate (INR)", "Qty", "Amount (INR)"],
        charges: rows([
            "Packing Material Cost", "Packing Labor Charges", "ISPM-15 Treatment Charges", "VCI Packaging Charges", "Custom Crating Charges (ODC)", "Palletization Charges", "Shrink / Stretch Wrap Charges", "Foam Padding / Cushioning", "Labelling - Material Cost", "Labelling - Printing Charges", "Labelling - Application Charges", "Barcode Printing Charges", "Metal Tag / Board Printing", "Marking (Stenciling) Charges", "Quality Inspection Charges", "Transportation (Door Delivery)", "Other Charges", "TOTAL CHARGES (INR)"
        ], ["unit", "rateInr", "qty", "amountInr"]),
    },
    {
        id: "warehouse",
        label: "Warehouse Inquiry",
        formNo: "COMPANY/EXIM/FRM-005",
        mode: "Truck",
        sections: [
            { title: "Inquiry Details", fields: ["Inquiry Ref No.", "Date", "Purpose", "Warehouse Type", "Storage Duration"] },
            { title: "Storage Requirements", fields: ["Commodity Description", "Cargo Nature", "No. of Packages", "Approx. Weight (MT)", "Total Volume (CBM)", "Total Area Required (sq.ft.)", "Temperature Requirement", "Stacking Allowed"] },
            { title: "Facility Details", fields: ["Warehouse Name & Address", "Contact Person", "Covered Area (sq.ft.)", "Total Area (sq.ft.)", "Working Hours", "CCTV Surveillance", "Fire Fighting System", "Pest Control", "ISPS Compliant", "AEO Certified", "Quote Validity"] },
        ],
        quoteColumns: ["Unit", "Rate (INR)", "Qty / Duration", "Amount (INR)"],
        charges: taggedRows([
            "Storage Rent (per sq.ft./month)", "Storage Rent (per CBM/month)", "Handling In Charges", "Handling Out Charges", "Loading / Unloading Charges", "Labor Charges (per hour)", "Weighment / Measurement Charges", "Palletization Charges", "Shrink Wrapping Charges", "Forklift Charges", "Crane Charges (if ODC)", "Insurance (per month)", "Security Charges", "Pest Control Charges", "Fire Fighting Equipment Surcharge", "Electricity Surcharge", "Weekend / Holiday Handling Surcharge", "Overtime Charges", "Documentation / EDI Charges", "Other Charges", "TOTAL WAREHOUSE CHARGES (INR)"
        ], ["unit", "rateInr", "qtyDuration", "amountInr"], {
            "Weighment / Measurement Charges": "weighment_charges",
            "Palletization Charges": "palletization_charges",
            "Storage Rent (per sq.ft./month)": "storage_charges",
            "Storage Rent (per CBM/month)": "storage_charges"
        }),
    },
    {
        id: "shippingNvocc",
        label: "Shipping Line / NVOCC",
        formNo: "COMPANY/EXIM/FRM-007",
        mode: "Sea",
        sections: [
            { title: "Inquiry Details", fields: ["Inquiry Ref No.", "Date", "Company Name", "Contact Person", "Email", "Phone", "Trade Lane", "Service Type"] },
            { title: "Routing & Schedule", fields: ["Place of Receipt", "Port of Loading", "Port of Discharge", "Place of Delivery", "Routing Preference", "Transshipment", "Transshipment Port", "Preferred ETD", "Required ETA"] },
            { title: "Cargo & Container Details", fields: ["Commodity Description", "HS Code", "Cargo Class", "Container Type", "Qty", "Gross Wt (KG)", "Cargo Temp (C)", "Special Req."] },
            { title: "Carrier Response Details", fields: ["Carrier Name", "Quote Ref / Contract No.", "Service Contract Ref", "Vessel Name / Voyage", "Sailing Frequency", "Transit Time (Days)", "Free Days (Demurrage)", "Free Days (Detention)", "Rate Validity"] },
        ],
        quoteColumns: ["Currency", "20' GP", "40' GP", "40' HC", "Per CBM (LCL)"],
        charges: taggedRows([
            "Base Ocean Freight", "BAF", "CAF", "PSS", "GRI", "EBS", "LSS", "THC - Origin", "THC - Destination", "ISPS Charges", "Documentation Fee", "BL Fee / Express BL Fee", "Seal Charges", "VGM Declaration Fee", "Container Deposit", "Port Surcharge", "Congestion Surcharge", "War Risk Premium", "Equipment Repositioning Surcharge", "Currency Adjustment Factor", "Demurrage (per day)", "Detention (per day)", "Reefer Plug-in Charges", "Reefer Monitoring Charges", "ODC Surcharge", "Other Surcharges", "TOTAL ESTIMATED SHIPPING COST"
        ], ["currency", "gp20", "gp40", "hc40", "lcl"], {
            "THC - Origin": "thc_origin",
            "THC - Destination": "thc_destination",
            "ISPS Charges": "isps_charges",
            "Documentation Fee": "documentation_fee",
            "BL Fee / Express BL Fee": "bl_fee",
            "Seal Charges": "seal_charges",
            "BAF": "baf_caf",
            "CAF": "baf_caf",
            "Currency Adjustment Factor": "baf_caf",
            "Demurrage (per day)": "demurrage_per_day",
            "Detention (per day)": "detention_per_day"
        }),
    },
    {
        id: "lclConsolidation",
        label: "LCL Consolidation Inquiry",
        formNo: "COMPANY/EXIM/FRM-008",
        mode: "Sea",
        sections: [
            { title: "Inquiry Details", fields: ["Inquiry Ref No.", "Date", "Direction", "Mode", "Cargo Nature", "Commodity", "DG Class"] },
            { title: "Cargo Details", fields: ["No. of Packages", "Package Type", "Total Gross Weight (KG)", "Total Volume (CBM)", "Port of Loading", "Port of Discharge", "Expected ETD", "Required ETA"] },
            { title: "Routing", fields: ["CFS of Origin", "CFS of Destination", "Consolidator / NVOCC", "Quote Reference", "Company Name", "Contact Person", "Phone", "Rate Validity"] },
        ],
        quoteColumns: ["Basis", "Rate (USD)", "Rate (INR)", "Remarks"],
        charges: taggedRows([
            "Ocean Freight (per WMT)", "Ocean Freight (per CBM)", "CFS Charges - Origin", "CFS Charges - Destination", "THC - Origin", "THC - Destination", "Documentation Fee", "BL Fee", "Consolidation Fee", "De-consolidation Fee", "Warehouse / Storage Charges", "Handling Charges", "ISPS Charges", "BAF / CAF", "Demurrage (per day)", "Detention (per day)", "Inland Transport (Door-Port)", "Inland Transport (Port-Door)", "Customs Clearance", "Other Charges", "TOTAL LCL COST"
        ], ["basis", "rateUsd", "rateInr", "remarks"], {
            "THC - Origin": "thc_origin",
            "THC - Destination": "thc_destination",
            "Documentation Fee": "documentation_fee",
            "BL Fee": "bl_fee",
            "ISPS Charges": "isps_charges",
            "BAF / CAF": "baf_caf",
            "Demurrage (per day)": "demurrage_per_day",
            "Detention (per day)": "detention_per_day",
            "Customs Clearance": "customs_clearance",
            "Inland Transport (Door-Port)": "inland_transport_door_port",
            "Inland Transport (Port-Door)": "inland_transport_port_door",
            "Warehouse / Storage Charges": "storage_charges"
        }),
    },
    {
        id: "airFreight",
        label: "Air Freight Inquiry",
        formNo: "COMPANY/EXIM/FRM-009",
        mode: "Air",
        sections: [
            { title: "Inquiry Details", fields: ["Inquiry Ref No.", "Date", "Direction", "Service Type", "Service Level", "Required Delivery Date"] },
            { title: "Air Freight Cargo Details", fields: ["Commodity Description", "No. of Packages", "Total Gross Weight (KG)", "Total Volume (CBM)", "Chargeable Weight (KG)", "Dimensions (L x W x H cm)", "Largest Piece (KG)", "Cargo Nature", "DG Classification"] },
            { title: "Routing & Schedule", fields: ["Place of Receipt", "Airport of Origin", "Airport of Destination", "Place of Delivery", "Preferred Airline", "Preferred Flight Date"] },
            { title: "Agent Details", fields: ["Company Name", "Contact Person", "Phone", "IATA Agent Code", "AWB Prefix", "Airline / Flight No.", "Departure", "Arrival", "Transit Time", "Connections", "Rate Validity"] },
        ],
        quoteColumns: ["Basis", "Rate (USD)", "Rate (INR)", "Amount"],
        charges: taggedRows([
            "Air Freight Rate (per KG)", "Fuel Surcharge (FSC)", "Security Surcharge (SSC)", "Screening Charges", "AWB Fee", "Documentation Charges", "Terminal Handling - Origin", "Terminal Handling - Destination", "Customs Clearance - Origin", "Customs Clearance - Destination", "Warehousing / Storage", "X-Ray / Screening Charges", "Dangerous Goods Handling Fee", "Live Animal Handling Fee", "Valuable Cargo Handling Fee", "Perishable Handling Fee", "Oversize / Heavy Cargo Surcharge", "Inland Transport (Door-Airport)", "Inland Transport (Airport-Door)", "Insurance (if CIP)", "Airline Devanning / ULD Build-up", "Other Charges", "TOTAL AIR FREIGHT COST"
        ], ["basis", "rateUsd", "rateInr", "amount"], {
            "Documentation Charges": "documentation_fee",
            "Terminal Handling - Origin": "thc_origin",
            "Terminal Handling - Destination": "thc_destination",
            "Customs Clearance - Origin": "customs_clearance",
            "Warehousing / Storage": "storage_charges",
            "Inland Transport (Door-Airport)": "inland_transport_door_port",
            "Inland Transport (Airport-Door)": "inland_transport_port_door"
        }),
    },
    {
        id: "originDestinationCharges",
        label: "Origin & Destination Charges",
        formNo: "COMPANY/EXIM/FRM-010",
        mode: "Multi",
        sections: [
            { title: "Shipment Reference", fields: ["Shipment ID", "Date", "Buyer / Consignee", "Shipping Line / Carrier", "POL", "POD", "Incoterm"] },
            { title: "Cost Summary", fields: ["Ocean / Air Freight", "Origin Charges (Total)", "Destination Charges (Total)", "Insurance Premium", "Inland Transport (Both Ends)", "Customs & Agency Fees", "Packing & Labelling", "Banking & LC Charges", "GRAND TOTAL - LANDED COST"] },
        ],
        quoteColumns: ["Payable To", "Currency", "Amount", "INR Equivalent"],
        charges: [
            ...taggedRows(["Terminal Handling Charges (THC)", "Container Freight Station (CFS) Charges", "Documentation Charges", "BL Fee / Express BL Fee", "Seal Charges", "VGM Verification Fee", "Customs Clearance Charges", "CHA Fees", "Port Dues / Port Charges", "Pilotage Charges", "Towage Charges", "Berthing Charges", "Stevedoring Charges", "Wharfage", "ISPS Compliance Charges", "Container Inspection Charges", "Factory Stuffing Charges", "Transport (Factory to Port)", "Lashing & Securing", "Fumigation Charges", "Certificate of Origin Fee", "Phytosanitary Certificate Fee", "Pre-Shipment Inspection Fee", "Legalization / Attestation Fee", "Insurance Premium (if CIF/CIP)", "Bank Charges / LC Opening Fee", "Other Origin Charges", "TOTAL ORIGIN CHARGES"], ["payableTo", "currency", "amount", "inrEquivalent"], {
                "Terminal Handling Charges (THC)": "thc_origin",
                "Documentation Charges": "documentation_fee",
                "BL Fee / Express BL Fee": "bl_fee",
                "Seal Charges": "seal_charges",
                "ISPS Compliance Charges": "isps_charges",
                "Lashing & Securing": "lashing_securing",
                "Customs Clearance Charges": "customs_clearance",
                "Transport (Factory to Port)": "inland_transport_door_port"
            }, "Origin Charges"),
            ...taggedRows(["Destination THC", "Destination CFS / De-stuffing Charges", "Destination Documentation Fee", "Delivery Order (DO) Fee", "Customs Clearance - Destination", "Destination Agent Fees", "Port Charges / Dues", "Demurrage Charges", "Detention Charges", "Storage Charges", "Container Cleaning Charges", "Inspection / Survey Fee", "Quarantine / Health Inspection", "Import Duty / Tariff (if DDP)", "VAT / GST at Destination (if DDP)", "Inland Transport (Port to Door)", "Warehouse Charges at Destination", "Unloading / Handling at Site", "Destination Insurance (if CIP/DDP)", "Bank Charges (LC Negotiation)", "Consular Fees / Legalization", "Other Destination Charges", "TOTAL DESTINATION CHARGES"], ["payableTo", "currency", "amount", "inrEquivalent"], {
                "Destination THC": "thc_destination",
                "Destination Documentation Fee": "documentation_fee",
                "Demurrage Charges": "demurrage_per_day",
                "Detention Charges": "detention_per_day",
                "Storage Charges": "storage_charges",
                "Inland Transport (Port to Door)": "inland_transport_port_door"
            }, "Destination Charges"),
        ],
    },
];

export const inquiryFormOptions = inquiryFormDefinitions.map(({ id, label, mode }) => ({ id, label, mode }));

export const getInquiryFormDefinition = (id: string) => inquiryFormDefinitions.find((form) => form.id === id);

export function buildInitialInquiryResponse(definition: InquiryFormDefinition): InquiryFormResponse {
    const fields = Object.fromEntries(definition.sections.flatMap((section) => section.fields.map((field) => [title(field), ""])));
    const charges = definition.charges.map((charge) => ({
        chargeHead: charge.chargeHead,
        ...Object.fromEntries(charge.columns.map((column) => [column, ""])),
    }));
    return { fields, charges };
}

import { mapSharedToFormColumns } from "./sharedCharges";

export function InquiryFormRenderer({
    definition,
    response,
    onChange,
    sharedKeys,
    sharedValues,
    currencyOptions = ["USD", "INR"],
}: {
    definition: InquiryFormDefinition;
    response: InquiryFormResponse;
    onChange: (response: InquiryFormResponse) => void;
    sharedKeys?: Set<string>;
    sharedValues?: Record<string, Record<string, string>>;
    currencyOptions?: string[];
}) {
    const setField = (key: string, value: string) => onChange({ ...response, fields: { ...response.fields, [key]: value } });
    const setCharge = (index: number, key: string, value: string) => {
        const charges = response.charges.map((row, rowIndex) => (rowIndex === index ? { ...row, [key]: value } : row));
        onChange({ ...response, charges });
    };

    const skippedCount = definition.charges.filter(
        (charge) => charge.chargeKey && sharedKeys?.has(charge.chargeKey)
    ).length;

    useEffect(() => {
        const totalIndex = definition.charges.findIndex(c => c.chargeHead.toUpperCase().includes("TOTAL"));
        if (totalIndex === -1) return;

        const totalCharge = definition.charges[totalIndex];
        let changed = false;
        const newCharges = [...response.charges];
        const newRow = { ...newCharges[totalIndex] };

        totalCharge.columns.forEach((col) => {
            if (col === "currency" || col === "remarks" || col === "unit" || col === "basis" || col === "payableTo") return;

            let sum = 0;
            for (let i = 0; i < totalIndex; i++) {
                const c = definition.charges[i];
                let valStr = response.charges[i]?.[col];
                
                if (c.chargeKey && sharedKeys?.has(c.chargeKey) && sharedValues) {
                    const mapped = mapSharedToFormColumns(sharedValues[c.chargeKey] || {}, c.columns);
                    valStr = mapped[col] || valStr;
                }
                
                const val = parseFloat(String(valStr || "").replace(/[^0-9.-]/g, ""));
                if (!isNaN(val)) sum += val;
            }

            const sumStr = sum > 0 ? sum.toFixed(2) : "";
            if (newRow[col] !== sumStr) {
                newRow[col] = sumStr;
                changed = true;
            }
        });

        if (changed) {
            newCharges[totalIndex] = newRow;
            onChange({ ...response, charges: newCharges });
        }
    }, [response.charges, sharedKeys, sharedValues, definition]);

    return (
        <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-100 px-5 py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#010073]">{definition.formNo}</p>
                <h2 className="text-base font-semibold text-gray-900">{definition.label}</h2>
            </div>
            <div className="space-y-6 p-5">
                {definition.sections.map((section) => (
                    <div key={section.title}>
                        <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-gray-500">{section.title}</h3>
                        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                            {section.fields.map((field) => {
                                const key = title(field);
                                return (
                                    <label key={field} className="block">
                                        <span className="mb-1 block text-xs font-semibold text-gray-600">{field}</span>
                                        <input
                                            value={response.fields[key] || ""}
                                            onChange={(event) => setField(key, event.target.value)}
                                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#010073] focus:outline-none focus:ring-2 focus:ring-[#010073]/20"
                                        />
                                    </label>
                                );
                            })}
                        </div>
                    </div>
                ))}
                <div className="overflow-x-auto rounded-xl border border-gray-200">
                    <table className="w-full text-sm">
                        <thead className="bg-[#010073] text-white">
                            <tr>
                                <th className="min-w-[260px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide">Charge Head</th>
                                {definition.quoteColumns.map((column) => (
                                    <th key={column} className="min-w-[140px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide">{column}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {definition.charges.map((charge, index) => {
                                if (charge.chargeKey && sharedKeys?.has(charge.chargeKey)) {
                                    return null;
                                }
                                const isTotalRow = charge.chargeHead.toUpperCase().includes("TOTAL");
                                return (
                                    <Fragment key={`${charge.chargeHead}-${index}`}>
                                        {charge.section && (
                                            <tr>
                                                <td colSpan={definition.quoteColumns.length + 1} className="bg-gray-50 px-4 py-2 text-xs font-bold uppercase tracking-wide text-gray-600">
                                                    {charge.section}
                                                </td>
                                            </tr>
                                        )}
                                        <tr className={isTotalRow ? "bg-emerald-50/50" : ""}>
                                            <td className={`px-4 py-3 text-gray-900 ${isTotalRow ? 'font-bold' : 'font-medium'}`}>{charge.chargeHead}</td>
                                            {charge.columns.map((column) => (
                                                <td key={column} className="px-3 py-2">
                                                    {column === "currency" ? (
                                                        <select
                                                            value={response.charges[index]?.[column] || ""}
                                                            onChange={(event) => setCharge(index, column, event.target.value)}
                                                            className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:border-[#010073] focus:outline-none"
                                                        >
                                                            <option value="">Select</option>
                                                            {currencyOptions.map((currency) => (
                                                                <option key={currency} value={currency}>{currency}</option>
                                                            ))}
                                                        </select>
                                                    ) : (
                                                        <input
                                                            value={response.charges[index]?.[column] || ""}
                                                            onChange={(event) => setCharge(index, column, event.target.value)}
                                                            readOnly={isTotalRow}
                                                            className={`w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:border-[#010073] focus:outline-none ${isTotalRow ? 'bg-emerald-100 font-bold text-emerald-900 cursor-not-allowed' : ''}`}
                                                        />
                                                    )}
                                                </td>
                                            ))}
                                        </tr>
                                    </Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                {skippedCount > 0 && (
                    <div className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50/50 px-4 py-2.5 text-xs text-blue-700">
                        <span className="relative flex h-2 w-2">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75"></span>
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-500"></span>
                        </span>
                        <span>
                            {skippedCount} shared charge{skippedCount > 1 ? "s" : ""} moved to the Shared Charges section above.
                        </span>
                    </div>
                )}
            </div>
        </section>
    );
}

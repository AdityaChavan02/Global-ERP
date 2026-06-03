export interface SharedChargeEntry {
    chargeKey: string;
    label: string;
    defaultColumns: string[];
    appearsIn: string[];
}

export const sharedChargesRegistry: SharedChargeEntry[] = [
    {
        chargeKey: "thc_origin",
        label: "THC - Origin",
        defaultColumns: ["currency", "rate", "remarks"],
        appearsIn: ["freightCost", "shippingNvocc", "lclConsolidation", "airFreight", "originDestinationCharges"]
    },
    {
        chargeKey: "thc_destination",
        label: "THC - Destination",
        defaultColumns: ["currency", "rate", "remarks"],
        appearsIn: ["freightCost", "shippingNvocc", "lclConsolidation", "airFreight", "originDestinationCharges"]
    },
    {
        chargeKey: "isps_charges",
        label: "ISPS Charges",
        defaultColumns: ["currency", "rate", "remarks"],
        appearsIn: ["freightCost", "shippingNvocc", "lclConsolidation", "originDestinationCharges"]
    },
    {
        chargeKey: "documentation_fee",
        label: "Documentation Fee",
        defaultColumns: ["currency", "rate", "remarks"],
        appearsIn: ["freightCost", "shippingNvocc", "lclConsolidation", "cfs", "airFreight", "originDestinationCharges"]
    },
    {
        chargeKey: "bl_fee",
        label: "BL Fee",
        defaultColumns: ["currency", "rate", "remarks"],
        appearsIn: ["freightCost", "shippingNvocc", "lclConsolidation", "originDestinationCharges"]
    },
    {
        chargeKey: "demurrage_per_day",
        label: "Demurrage (per day)",
        defaultColumns: ["currency", "rate", "remarks"],
        appearsIn: ["freightCost", "shippingNvocc", "lclConsolidation", "cfs", "originDestinationCharges"]
    },
    {
        chargeKey: "detention_per_day",
        label: "Detention (per day)",
        defaultColumns: ["currency", "rate", "remarks"],
        appearsIn: ["freightCost", "shippingNvocc", "lclConsolidation", "cfs", "originDestinationCharges"]
    },
    {
        chargeKey: "baf_caf",
        label: "BAF / CAF",
        defaultColumns: ["currency", "rate", "remarks"],
        appearsIn: ["freightCost", "shippingNvocc", "lclConsolidation"]
    },
    {
        chargeKey: "customs_clearance",
        label: "Customs Clearance",
        defaultColumns: ["currency", "rate", "remarks"],
        appearsIn: ["lclConsolidation", "airFreight", "originDestinationCharges"]
    },
    {
        chargeKey: "inland_transport_door_port",
        label: "Inland Transport (Door-Port)",
        defaultColumns: ["currency", "rate", "remarks"],
        appearsIn: ["freightCost", "lclConsolidation", "airFreight", "originDestinationCharges"]
    },
    {
        chargeKey: "inland_transport_port_door",
        label: "Inland Transport (Port-Door)",
        defaultColumns: ["currency", "rate", "remarks"],
        appearsIn: ["freightCost", "lclConsolidation", "airFreight", "originDestinationCharges"]
    },
    {
        chargeKey: "seal_charges",
        label: "Seal Charges",
        defaultColumns: ["currency", "rate", "remarks"],
        appearsIn: ["freightCost", "shippingNvocc", "originDestinationCharges"]
    },
    {
        chargeKey: "weighment_charges",
        label: "Weighment Charges",
        defaultColumns: ["unit", "rate", "qty", "amount", "remarks"],
        appearsIn: ["cfs", "warehouse"]
    },
    {
        chargeKey: "palletization_charges",
        label: "Palletization Charges",
        defaultColumns: ["unit", "rate", "qty", "amount", "remarks"],
        appearsIn: ["cfs", "warehouse"]
    },
    {
        chargeKey: "lashing_securing",
        label: "Lashing & Securing",
        defaultColumns: ["unit", "rate", "qty", "amount", "remarks"],
        appearsIn: ["cfs", "originDestinationCharges"]
    },
    {
        chargeKey: "storage_charges",
        label: "Storage Charges",
        defaultColumns: ["unit", "rate", "qty", "amount", "remarks"],
        appearsIn: ["cfs", "warehouse", "airFreight", "lclConsolidation", "originDestinationCharges"]
    }
];

export function getSharedChargeEntry(key: string): SharedChargeEntry | undefined {
    return sharedChargesRegistry.find(entry => entry.chargeKey === key);
}

export function computeSharedKeysForPackage(formIds: string[]): Set<string> {
    const sharedKeys = new Set<string>();
    for (const entry of sharedChargesRegistry) {
        const count = entry.appearsIn.filter(fId => formIds.includes(fId)).length;
        if (count >= 2) {
            sharedKeys.add(entry.chargeKey);
        }
    }
    return sharedKeys;
}

export function validatePackage(formIds: string[]) {
    const sharedKeysSet = computeSharedKeysForPackage(formIds);
    const sharedKeys = Array.from(sharedKeysSet);
    const hasSharedCharges = sharedKeys.length > 0;
    const message = hasSharedCharges
        ? `This package contains shared charges across forms. Vendors will see a unified shared charges section.`
        : "";
    return { hasSharedCharges, sharedKeys, message };
}

export function mapSharedToFormColumns(
    sharedValues: Record<string, string>,
    targetColumns: string[]
): Record<string, string> {
    const result: Record<string, string> = {};
    for (const col of targetColumns) {
        if (col === "currency") {
            result[col] = sharedValues.currency || "";
        } else if (col === "remarks") {
            result[col] = sharedValues.remarks || "";
        } else if (["unit", "basis", "payableTo"].includes(col)) {
            result[col] = sharedValues.unit || sharedValues.basis || sharedValues.payableTo || "";
        } else if (["rateInr", "rateUsd"].includes(col)) {
            result[col] = sharedValues.rate || sharedValues.amount || "";
        } else if (["amount", "amountInr", "inrEquivalent"].includes(col)) {
            result[col] = sharedValues.amount || sharedValues.rate || "";
        } else if (["gp20", "gp40", "hc40", "lcl"].includes(col)) {
            result[col] = sharedValues.rate || sharedValues.amount || "";
        } else if (["qty", "qtyDuration"].includes(col)) {
            result[col] = sharedValues.qty || "";
        }
    }
    return result;
}

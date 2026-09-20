# Requirements Document

## Introduction

The the organization Export Vertical sends "inquiry packages" to logistics vendors — bundles of multiple inquiry forms (e.g. FRM-007 Shipping Line + FRM-004 CFS + FRM-005 Warehouse) dispatched together in a single vendor portal link. Because each form is independently defined with its own charge schedule, certain charge heads (THC, Documentation Fee, ISPS, Demurrage, Detention, etc.) appear in more than one form. A vendor filling a multi-form package is currently asked to enter the same charge value multiple times, causing confusion, data inconsistency, and broken cost comparison on the the organization side.

This feature introduces a **shared charge deduplication layer** — a rendering and data-merging mechanism that identifies charge rows shared across two or more forms in a package, presents them once in a dedicated "Shared Charges" section at the top of the vendor portal, and automatically merges the filled values back into every relevant form's charge array before submission. The backend receives complete, self-contained per-form data and requires no changes.

---

## Glossary

- **Inquiry Package**: A set of one or more inquiry form IDs dispatched together to a vendor via a single portal link, identified by a `packageId`.
- **Inquiry Form**: A structured form definition (`InquiryFormDefinition`) with sections, fields, and a charge schedule (`InquiryChargeRow[]`).
- **Charge Row / Charge Head**: A single line item in a form's charge schedule (e.g. "THC — Origin", "Documentation Fee").
- **Charge Key (`chargeKey`)**: A stable, machine-readable identifier (e.g. `thc_origin`) that uniquely names a charge head across forms. When two forms share the same `chargeKey`, that charge is considered cross-form.
- **Shared Charge**: A charge head whose `chargeKey` appears in two or more forms selected in the current package.
- **Shared Charges Registry**: A flat key-value map (`sharedCharges`) that declares every cross-form charge head, its display label, its default input columns, and the list of form IDs it appears in.
- **Shared Charges Section**: A visually distinct UI block rendered at the top of the vendor portal (below vendor details, above individual forms) that collects all shared charges once.
- **InquiryFormRenderer**: The existing React component that renders a single form's sections and charge table.
- **ExportInquiryForm**: The vendor-facing page that assembles the full package portal.
- **ExportDashboard**: The EXIM team's internal management page for creating packages, reviewing submissions, and comparing vendor quotes.
- **Vendor Portal**: The public-facing URL a vendor opens to fill and submit an inquiry package.
- **Package Validation**: A pre-send check run in `ExportDashboard` before dispatching inquiry links to vendors.
- **Merge / Copy-back**: The process of writing shared charge values into each relevant form's charge array before the final submission payload is assembled.
- **FRM-003**: Freight & Cost Inquiry form (`freightCost`).
- **FRM-004**: CFS Inquiry form (`cfs`).
- **FRM-005**: Warehouse Inquiry form (`warehouse`).
- **FRM-006**: Packing & Labelling Inquiry form (`packingLabel`).
- **FRM-007**: Shipping Line / NVOCC form (`shippingNvocc`).
- **FRM-008**: LCL Consolidation Inquiry form (`lclConsolidation`).
- **FRM-009**: Air Freight Inquiry form (`airFreight`).
- **FRM-010**: Origin & Destination Charges form (`originDestinationCharges`).

---

## Requirements

### Requirement 1: Shared Charges Registry

**User Story:** As an EXIM developer, I want a centralised registry of cross-form charge heads, so that the system has a single source of truth for which charges are shared and which forms they belong to.

#### Acceptance Criteria

1. THE `sharedCharges` Registry SHALL contain exactly the following sixteen entries, each with a `chargeKey`, a `label`, a `defaultColumns` array, and an `appearsIn` array of form IDs:

   | chargeKey | label | appearsIn |
   |---|---|---|
   | `thc_origin` | THC — Origin | FRM-007, FRM-008, FRM-010 |
   | `thc_destination` | THC — Destination | FRM-007, FRM-008, FRM-010 |
   | `isps_charges` | ISPS Charges | FRM-007, FRM-008, FRM-010 |
   | `documentation_fee` | Documentation Fee | FRM-007, FRM-008, FRM-004, FRM-010 |
   | `bl_fee` | BL Fee | FRM-007, FRM-008, FRM-010 |
   | `demurrage_per_day` | Demurrage (per day) | FRM-007, FRM-008, FRM-004, FRM-010 |
   | `detention_per_day` | Detention (per day) | FRM-007, FRM-008, FRM-004, FRM-010 |
   | `baf_caf` | BAF / CAF | FRM-007, FRM-008 |
   | `customs_clearance` | Customs Clearance | FRM-008, FRM-010 |
   | `inland_transport_door_port` | Inland Transport (Door to Port) | FRM-008, FRM-010 |
   | `inland_transport_port_door` | Inland Transport (Port to Door) | FRM-008, FRM-010 |
   | `seal_charges` | Seal Charges | FRM-007, FRM-010 |
   | `weighment_charges` | Weighment / Measurement Charges | FRM-004, FRM-005 |
   | `palletization_charges` | Palletization Charges | FRM-004, FRM-005 |
   | `lashing_securing` | Lashing & Securing | FRM-004, FRM-010 |
   | `storage_charges` | Storage Charges | FRM-004, FRM-005, FRM-010 |

2. THE Registry SHALL be defined as a TypeScript constant exported from `exportInquiryForms.tsx` so that both the vendor portal and the dashboard can import it without duplication.

3. WHEN a `chargeKey` is looked up in the Registry, THE Registry SHALL return the full entry including `label`, `defaultColumns`, and `appearsIn` in O(1) time (map lookup).

---

### Requirement 2: Extended InquiryChargeRow Type

**User Story:** As an EXIM developer, I want each charge row definition to optionally carry a `chargeKey`, so that the renderer can identify which rows are shared without scanning charge head labels.

#### Acceptance Criteria

1. THE `InquiryChargeRow` interface SHALL include an optional field `chargeKey?: string`.

2. WHEN `chargeKey` is absent, `undefined`, or `null` on a charge row, THE system SHALL treat that row as form-specific and always render it inside its own form's charge table — regardless of whether a `sharedChargeKeys` set is active.

3. THE addition of `chargeKey` to `InquiryChargeRow` SHALL be backward-compatible — all existing charge rows without `chargeKey` SHALL continue to render correctly without any code changes to their definitions.

4. THE `exportInquiryForms.tsx` file SHALL add `chargeKey` to every charge row in FRM-003, FRM-004, FRM-005, FRM-007, FRM-008, FRM-009, and FRM-010 wherever the charge head matches a key in the Shared Charges Registry. Charge rows with no matching registry entry SHALL remain unchanged (no `chargeKey` added).

---

### Requirement 3: Shared Charge Key Computation

**User Story:** As a vendor filling a multi-form package, I want the system to automatically detect which charges appear in more than one of my assigned forms, so that I am never asked to fill the same charge twice.

#### Acceptance Criteria

1. WHEN the `ExportInquiryForm` page renders, THE system SHALL compute a `sharedChargeKeys` set by iterating all `selectedForms`, collecting every `chargeKey` value from every charge row, and retaining only those keys that appear in two or more distinct selected forms.

2. WHEN a package contains only one selected form, THE `sharedChargeKeys` set SHALL be empty and no Shared Charges Section SHALL be rendered.

3. WHEN a package contains two or more selected forms that share at least one `chargeKey`, THE `sharedChargeKeys` set SHALL contain exactly those keys — no more, no fewer.

4. THE computation SHALL be performed using `useMemo` and SHALL recompute only when `selectedForms` changes.

---

### Requirement 4: Shared Charges Section — Vendor Portal

**User Story:** As a vendor filling a multi-form package, I want to see all shared charges grouped in a single section at the top of the portal, so that I fill each shared charge exactly once.

#### Acceptance Criteria

1. WHEN `sharedChargeKeys` is non-empty, THE `ExportInquiryForm` page SHALL render a `SharedChargesSection` component positioned below the Vendor Details section and above the first `InquiryFormRenderer`.

2. THE `SharedChargesSection` SHALL display a blue-tinted header (background `#EFF6FF` or equivalent, border `#BFDBFE`, text `#1E40AF`) containing the title "Shared Charges" and the explanatory note: "These charges apply across multiple forms in this package. Fill them once."

3. THE `SharedChargesSection` SHALL render a single charge table with one row per shared charge key. Each row SHALL display:
   - The charge head label from the Registry.
   - Small badge(s) listing the form labels (not IDs) of the forms in the current package that reference this key.
   - One input cell per column defined in the Registry's `defaultColumns` for that key.

4. WHEN a vendor enters a value in a shared charge row, THE `ExportInquiryForm` page SHALL store that value in a top-level `sharedChargeValues` state of type `Record<chargeKey, Record<column, string>>`.

5. THE `SharedChargesSection` SHALL NOT render when `sharedChargeKeys` is empty (single-form package or no overlapping keys).

---

### Requirement 5: Suppression of Shared Rows in Individual Form Tables

**User Story:** As a vendor filling a multi-form package, I want shared charge rows to disappear from individual form tables once they are captured in the Shared Charges Section, so that I am not confused by duplicate rows.

#### Acceptance Criteria

1. WHEN rendering an `InquiryFormRenderer` for a form that is part of a multi-form package, THE renderer SHALL accept an optional `sharedChargeKeys` prop of type `Set<string>`.

2. WHEN a charge row has a `chargeKey` that is present in the `sharedChargeKeys` set, THE renderer SHALL skip rendering that row in the individual form's charge table.

3. WHEN a charge row has no `chargeKey`, or its `chargeKey` is not in the `sharedChargeKeys` set, THE renderer SHALL render that row normally — no change in behaviour.

4. WHEN `sharedChargeKeys` is not provided (single-form package or legacy usage), THE renderer SHALL render all charge rows as before, preserving full backward compatibility.

5. WHEN `sharedChargeKeys` is provided but a charge row has no `chargeKey` (absent, `undefined`, or `null`), THE renderer SHALL display that row regardless — rows without a `chargeKey` are always treated as non-shared and are never suppressed.

---

### Requirement 6: Merge-back of Shared Charge Values on Submit

**User Story:** As the the organization backend system, I want each submitted form's charge array to be complete and self-contained, so that downstream processing in ExportDashboard does not need to understand the shared charges concept.

#### Acceptance Criteria

1. WHEN the vendor clicks "Submit Inquiry Package", THE `ExportInquiryForm` page SHALL, before assembling the final payload, iterate every form in `selectedForms` and for each shared charge key that appears in that form's charge rows, copy the value from `sharedChargeValues` into the corresponding entry in that form's `responses` charge array.

2. THE merge SHALL match charge rows by `chargeKey` — not by index or label — to ensure correctness even if charge row order differs between forms.

3. AFTER the merge, THE final `inquiryForms` payload sent to the backend SHALL contain complete charge arrays for every form, with shared charge values populated in each relevant form.

4. THE `InquiryFormResponse` type SHALL be extended to include an optional top-level field `sharedCharges?: Record<string, Record<string, string>>` so that the raw shared values are also preserved in the submission for audit purposes.

5. THE backend submission function `submitExportInquiryFormToBackend` SHALL receive the merged payload and SHALL NOT require any changes to its signature or internal logic.

---

### Requirement 7: Package Validation Banner — ExportDashboard

**User Story:** As an EXIM executive creating an inquiry package, I want to see an informational banner when the selected forms contain shared charges, so that I understand what the vendor will experience before sending the package.

#### Acceptance Criteria

1. WHEN the EXIM executive selects two or more forms in the "Create Inquiry Package" panel of `ExportDashboard`, THE system SHALL run a `validatePackage(selectedFormIds)` check.

2. WHEN `validatePackage` detects that at least two selected forms share one or more `chargeKey` values, THE dashboard SHALL display an informational banner with the message: "This package contains shared charges across forms. Vendors will see a unified shared charges section."

3. THE banner SHALL use a blue informational style (not a warning or error) and SHALL NOT block the user from sending the package.

4. WHEN the selected forms have no overlapping charge keys, THE banner SHALL not be displayed.

5. THE `validatePackage` function SHALL be a pure function that accepts `selectedFormIds: string[]` and returns `{ hasSharedCharges: boolean; sharedKeys: string[] }`.

6. IF `validatePackage` throws or fails to execute due to a system error, THE dashboard SHALL allow the EXIM executive to proceed with sending the package — validation failure SHALL NOT block dispatch.

---

### Requirement 8: Per-Form Comparison View — ExportDashboard

**User Story:** As an EXIM executive reviewing vendor responses, I want to see a structured side-by-side comparison of all vendor quotes organised by form and charge head, so that I can make an informed vendor selection decision.

#### Acceptance Criteria

1. WHEN the EXIM executive opens the comparison modal for an inquiry package, THE `ExportDashboard` SHALL render a per-form comparison layout: for each form in the package, a sub-table with one column per vendor and one row per charge head.

2. WHEN the package contains shared charges, THE comparison modal SHALL display a "Shared Charges" comparison block at the top of the modal, before the per-form sub-tables, showing one row per shared charge key and one column per vendor.

3. THE shared charges comparison block SHALL NOT repeat shared charge rows inside the individual form sub-tables.

4. WHEN a vendor's submission does not contain a value for a given charge head, THE comparison cell SHALL display "—" (em dash).

5. THE existing modal trigger (the "Compare" button in the Inquiry Response Packages table) SHALL continue to work without any change to its click handler.

---

### Requirement 9: Visual Design Constraints

**User Story:** As a vendor or EXIM executive, I want the Shared Charges Section to be visually distinct from individual form sections, so that its special role is immediately clear.

#### Acceptance Criteria

1. THE `SharedChargesSection` header SHALL use a blue-tinted background (`bg-blue-50` or equivalent), a blue border (`border-blue-200`), and blue heading text (`text-blue-900`).

2. THE form badges inside each shared charge row SHALL use a small pill style consistent with the existing badge components in the portal (blue background, blue text, rounded-full).

3. WHEN rendered on a single-form package, THE page layout SHALL be visually identical to the current layout — no empty sections, no extra whitespace, no visual regression.

4. THE `SharedChargesSection` table header row SHALL use the same `bg-[#010073] text-white` style as the existing charge tables in `InquiryFormRenderer` for visual consistency.

---

### Requirement 10: Backward Compatibility and Additive-Only Changes

**User Story:** As an EXIM developer, I want all existing form IDs, field structures, API contracts, and single-form vendor flows to remain unchanged, so that the deduplication layer does not break any current functionality.

#### Acceptance Criteria

1. THE addition of `chargeKey` fields to form definitions in `exportInquiryForms.tsx` SHALL be purely additive — no existing `chargeHead` label, column key, section grouping, or form structure SHALL be removed or renamed.

2. WHEN a vendor accesses a single-form package URL, THE rendered page SHALL be functionally and visually identical to the current implementation.

3. THE `InquiryFormRenderer` component interface SHALL remain backward-compatible — the new `sharedChargeKeys` prop SHALL be optional with a default of an empty set.

4. THE `submitExportInquiryFormToBackend` API function signature SHALL remain unchanged.

5. THE `ExportDashboard` form selection UI, package ID field, vendor selection list, and send-package flow SHALL remain unchanged except for the addition of the informational banner described in Requirement 7.

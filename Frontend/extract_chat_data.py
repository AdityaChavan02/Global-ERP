import os
import re

chat_tsx_path = r"c:\Users\KIIT0001\globalerp\Global-ERP\Frontend\src\app\components\chat.tsx"
chat_data_path = r"c:\Users\KIIT0001\globalerp\Global-ERP\Frontend\src\app\components\chatData.ts"

with open(chat_tsx_path, "r", encoding="utf-8") as f:
    content = f.read()

# The types block starts at line 38, after imports
# Let's find the start of types
type_start_idx = content.find("// ─── Types ───────────────────────────────────────────────────────────────────")

# The data block ends with employeeData
employee_data_end_str = "];\n\n// ─── Component ────────────────────────────────────────────────────────────────"
data_end_idx = content.find(employee_data_end_str) + 3 # Include the `];\n`

if type_start_idx == -1 or data_end_idx == -1:
    print("Could not find start or end markers for the main data block.")
    exit(1)

extracted_types_and_data = content[type_start_idx:data_end_idx]

# We also need to extract `employeeHeaderLabels` from inside the component
header_labels_start_str = "  const employeeHeaderLabels: Record<string, string> = {"
header_labels_start_idx = content.find(header_labels_start_str)

if header_labels_start_idx != -1:
    # Find the end of this block
    header_labels_end_str = "  };\n\n  const formatEmployeeQueryCell"
    header_labels_end_idx = content.find(header_labels_end_str) + 4
    extracted_header_labels = content[header_labels_start_idx:header_labels_end_idx]
else:
    extracted_header_labels = ""

# Process the extracted text to add `export ` before all `interface` and `const`
def add_exports(text):
    text = re.sub(r'^interface ', 'export interface ', text, flags=re.MULTILINE)
    text = re.sub(r'^const ', 'export const ', text, flags=re.MULTILINE)
    # also for employeeHeaderLabels which has indentation
    text = re.sub(r'^\s*const employeeHeaderLabels', 'export const employeeHeaderLabels', text, flags=re.MULTILINE)
    return text

chat_data_content = add_exports(extracted_types_and_data)
if extracted_header_labels:
    chat_data_content += "\n// ─── Employee Header Labels ─────────────────────────────────────────────────\n\n"
    chat_data_content += add_exports(extracted_header_labels)

# Write to chatData.ts
with open(chat_data_path, "w", encoding="utf-8") as f:
    f.write(chat_data_content)
    print(f"Created {chat_data_path}")

# Now update chat.tsx
# Create the import statement
exports_to_import = [
    "TableData", "ResumeCard", "Message", "ChatHistory", "ExamplePrompt",
    "departments", "departmentIdMap", "resumeData", "departmentPrompts",
    "predefinedResponses", "genericFallback", "nbcDoorData", "nbcWindowData",
    "nbcRoomSizeData", "nbcStaircaseData", "midcIndustrialDoorData", "midcWindowVentData",
    "midcSetbackData", "structuralLoadData", "ftaListData", "activeShipmentData",
    "hsCodeData", "exportComplianceData", "exportPortalsData", "rodtepRatesData",
    "countryExportStatsData", "exportIncentivesData", "employeeData", "employeeHeaderLabels"
]

import_stmt = f"import {{\n  {', '.join(exports_to_import[:10])},\n  {', '.join(exports_to_import[10:20])},\n  {', '.join(exports_to_import[20:])}\n}} from \"./chatData\";\n\n"

# Remove the extracted sections from chat.tsx
new_content = content[:type_start_idx] + import_stmt + content[data_end_idx:]

if header_labels_start_idx != -1:
    # Need to find the exact indices again in the new_content
    new_header_labels_start_idx = new_content.find(header_labels_start_str)
    new_header_labels_end_idx = new_content.find(header_labels_end_str) + 4
    if new_header_labels_start_idx != -1:
        new_content = new_content[:new_header_labels_start_idx] + new_content[new_header_labels_end_idx:]

with open(chat_tsx_path, "w", encoding="utf-8") as f:
    f.write(new_content)
    print(f"Updated {chat_tsx_path}")


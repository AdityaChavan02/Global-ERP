import re

chat_tsx_path = r"c:\Users\KIIT0001\globalerp\Global-ERP\Frontend\src\app\components\chat.tsx"

with open(chat_tsx_path, "r", encoding="utf-8") as f:
    content = f.read()

# 1. Fix userText unused
content = content.replace("const getBotResponse = (userText: string): {", "const getBotResponse = (_userText: string): {")

# 2. Fix ResumeCard properties
content = content.replace("""export interface ResumeCard {
  name: string;
  role: string;
  exp: string;
  status: "Shortlisted" | "Rejected" | "Under Review";
  dept: string;
}""", """export interface ResumeCard {
  name: string;
  role: string;
  exp: string;
  status: "Shortlisted" | "Rejected" | "Under Review";
  dept: string;
  level?: string;
  initials?: string;
  skills?: string[];
}""")

# 3. Fix departmentPrompts
old_prompts = """export const departmentPrompts: Record<string, string[]> = {
  "Architecture": ["What are the NBC standards for room sizes?", "Show me the NBC door elevation diagram.", "What are the ventilation requirements?"],
  "Structural": ["What is the load calculation table?", "What are the structural load requirements?", "Show me the MIDC industrial layout."],
  "MEP": ["What are the MEP standards?", "Show me the MEP layout?", "What are the ventilation requirements?"],
  "Export": ["What are the export portals?", "Show me the HS Codes.", "What is the status of active shipments?"],
  "Procurement": ["What RFQs were mailed this week?", "Show me the procurement list.", "What are the active vendors?"],
  "Sales": ["What are the sales targets?", "Show me the sales report.", "What are the active leads?"],
  "PMG": ["What is the project status?", "Show me the project timeline.", "What are the milestones?"],
  "HR": ["Show me the employee data.", "What is the HR policy?", "Show me the resumes for Architecture."],
  "Admin": ["Show me all employees.", "What is the onboarding list?", "Show me the employee details."],
  "IT": ["What are the IT assets?", "Show me the IT policy.", "What are the active issues?"]
};"""

new_prompts = """export const departmentPrompts: Record<string, { prompt: string, label: string }[]> = {
  "Architecture": [
    { prompt: "What are the NBC standards for room sizes?", label: "NBC Room Sizes" },
    { prompt: "Show me the NBC door elevation diagram.", label: "Door Diagram" },
    { prompt: "What are the ventilation requirements?", label: "Ventilation" }
  ],
  "Structural": [
    { prompt: "What is the load calculation table?", label: "Load Table" },
    { prompt: "What are the structural load requirements?", label: "Load Requirements" },
    { prompt: "Show me the MIDC industrial layout.", label: "MIDC Layout" }
  ],
  "MEP": [
    { prompt: "What are the MEP standards?", label: "MEP Standards" },
    { prompt: "Show me the MEP layout?", label: "MEP Layout" },
    { prompt: "What are the ventilation requirements?", label: "Ventilation" }
  ],
  "Export": [
    { prompt: "What are the export portals?", label: "Export Portals" },
    { prompt: "Show me the HS Codes.", label: "HS Codes" },
    { prompt: "What is the status of active shipments?", label: "Shipments" }
  ],
  "Procurement": [
    { prompt: "What RFQs were mailed this week?", label: "Recent RFQs" },
    { prompt: "Show me the procurement list.", label: "Procurement List" },
    { prompt: "What are the active vendors?", label: "Active Vendors" }
  ],
  "Sales": [
    { prompt: "What are the sales targets?", label: "Sales Targets" },
    { prompt: "Show me the sales report.", label: "Sales Report" },
    { prompt: "What are the active leads?", label: "Active Leads" }
  ],
  "PMG": [
    { prompt: "What is the project status?", label: "Project Status" },
    { prompt: "Show me the project timeline.", label: "Timeline" },
    { prompt: "What are the milestones?", label: "Milestones" }
  ],
  "HR": [
    { prompt: "Show me the employee data.", label: "Employee Data" },
    { prompt: "What is the HR policy?", label: "HR Policy" },
    { prompt: "Show me the resumes for Architecture.", label: "Arch Resumes" }
  ],
  "Admin": [
    { prompt: "Show me all employees.", label: "All Employees" },
    { prompt: "What is the onboarding list?", label: "Onboarding List" },
    { prompt: "Show me the employee details.", label: "Employee Details" }
  ],
  "IT": [
    { prompt: "What are the IT assets?", label: "IT Assets" },
    { prompt: "Show me the IT policy.", label: "IT Policy" },
    { prompt: "What are the active issues?", label: "Active Issues" }
  ]
};"""

content = content.replace(old_prompts, new_prompts)

# 4. Fix TableData rows type
content = content.replace("rows: (string | React.ReactNode)[][];", "rows: string[][];")

with open(chat_tsx_path, "w", encoding="utf-8") as f:
    f.write(content)

print("chat.tsx TypeScript errors fixed successfully.")

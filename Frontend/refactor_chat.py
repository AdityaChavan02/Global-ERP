import re

chat_tsx_path = r"c:\Users\KIIT0001\globalerp\Global-ERP\Frontend\src\app\components\chat.tsx"

with open(chat_tsx_path, "r", encoding="utf-8") as f:
    content = f.read()

# 1. Remove the chatData import completely
content = re.sub(r'import\s*\{[^}]*\}\s*from\s*"./chatData";\n*', '', content)

# 2. Insert necessary types and UI configs just before "export default function Chat()"
types_and_configs = """// ─── Types & Minimal Configs ─────────────────────────────────────────────────

export interface TableData {
  headers: string[];
  rows: (string | React.ReactNode)[][];
}

export interface ResumeCard {
  name: string;
  role: string;
  exp: string;
  status: "Shortlisted" | "Rejected" | "Under Review";
  dept: string;
}

export interface Message {
  id: number;
  text: string;
  sender: "user" | "bot";
  timestamp: Date;
  tableData?: TableData;
  diagramType?: "nbc-door-elevation" | "nbc-staircase-section" | "midc-setback-plan" | "nbc-room-layout" | "nbc-window-elevation" | "midc-industrial-layout";
  resumeCards?: ResumeCard[];
  showPortalLinks?: boolean;
  showExportDashboardButton?: boolean;
  employeeTable?: boolean;
}

export interface ChatHistory {
  id: number;
  title: string;
  messages: Message[];
  timestamp: Date;
}

export const departments = ["Architecture", "Structural", "MEP", "Export", "Procurement", "Sales", "PMG", "HR", "Admin", "IT"];

export const departmentIdMap: Record<string, string> = {
  "arch": "Architecture",
  "struct": "Structural",
  "mep": "MEP",
  "exp": "Export",
  "proc": "Procurement",
  "sales": "Sales",
  "pmg": "PMG",
  "hr": "HR",
  "admin": "Admin",
  "it": "IT"
};

export const departmentPrompts: Record<string, string[]> = {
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
};

// ─── Component ────────────────────────────────────────────────────────────────"""

content = content.replace("// ─── Component ────────────────────────────────────────────────────────────────", types_and_configs)

# 3. Replace `getBotResponse` with a simplified version
start_idx = content.find("const getBotResponse =")
end_idx = content.find("const formatEmployeeQueryCell")

if start_idx != -1 and end_idx != -1:
    simplified_bot = """const getBotResponse = (userText: string): {
    text: string;
    tableData?: TableData;
    diagramType?: Message["diagramType"];
    resumeCards?: ResumeCard[];
    showPortalLinks?: boolean;
    showExportDashboardButton?: boolean;
    employeeTable?: boolean;
  } => {
    return { text: `Thank you for your message. I'm the ${selectedDept} AI assistant. The backend logic for this department is currently unavailable.` };
  };

  """
    content = content[:start_idx] + simplified_bot + content[end_idx:]
else:
    print("Could not find getBotResponse bounds.")

# 4. Remove `employeeHeaderLabels` dependency if it exists in formatEmployeeQueryHeader
# In chat.tsx, `employeeHeaderLabels` is used in formatEmployeeQueryHeader
employee_header_labels_block = """  const formatEmployeeQueryHeader = (header: string): string => {
    if (employeeHeaderLabels[header]) {
      return employeeHeaderLabels[header];
    }"""
employee_header_labels_replacement = """  const formatEmployeeQueryHeader = (header: string): string => {"""
content = content.replace(employee_header_labels_block, employee_header_labels_replacement)

with open(chat_tsx_path, "w", encoding="utf-8") as f:
    f.write(content)

print("chat.tsx refactored successfully.")

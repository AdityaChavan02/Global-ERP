export const EMPLOYEE_QUERY_MAX_LENGTH = 500;

const EMPLOYEE_QUERY_KEYWORDS = [
  "employee",
  "employees",
  "empno",
  "emp id",
  "staff",
  "designation",
  "department",
  "reporting manager",
  "joining date",
  "date of birth",
  "dob",
  "contact",
  "email",
  "mobile",
  "address",
  "aadhaar",
  "pan",
  "passport",
  "license",
  "grade",
  "marital",
  "nationality",
  "hobbies",
  "training",
  "education",
  "employment",
  "family",
  "reference",
  "emergency",
  "illness",
  "joined",
  "joining",
  "doj",
  "headcount",
];

export function sanitizeEmployeeQuestion(input: unknown): string {
  if (typeof input !== "string") {
    return "";
  }

  return input
    .normalize("NFKC")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, EMPLOYEE_QUERY_MAX_LENGTH);
}

export function isEmployeeQueryCandidate(question: string): boolean {
  if (!question) {
    return false;
  }

  const normalized = question.toLowerCase();
  return EMPLOYEE_QUERY_KEYWORDS.some((keyword) => normalized.includes(keyword));
}

export function isPrivilegedEmployeeDepartment(departmentId?: string | null): boolean {
  if (!departmentId) {
    return false;
  }

  const normalized = departmentId.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return normalized.includes("admin") || normalized.includes("hr");
}

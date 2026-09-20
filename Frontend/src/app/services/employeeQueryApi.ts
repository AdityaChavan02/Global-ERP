import { request } from "./apiClient";

export interface EmployeeQueryResult {
  answer: string;
  sql: string;
  rowCount: number;
  rows: Record<string, unknown>[];
  columns: string[];
}

export function queryEmployeeData(question: string): Promise<EmployeeQueryResult> {
  return request<EmployeeQueryResult>("/employee-query", {
    method: "POST",
    body: JSON.stringify({ question }),
  });
}

import prisma from "../../prisma/client";
import { isEmployeeQueryCandidate, sanitizeEmployeeQuestion } from "./inputSanitizer";
import { generateEmployeeSql } from "./geminiSqlService";
import { validateEmployeeSql } from "./sqlValidator";

const DEFAULT_MAX_ROWS = 50;

function buildSummary(
  question: string,
  rowCount: number,
  rows: Record<string, unknown>[]
): string {
  if (rowCount === 0) {
    return "No matching employee records were found.";
  }

  const normalizedQuestion = question.toLowerCase();
  if (/\bcount\b|\bhow many\b|\btotal\b/.test(normalizedQuestion)) {
    const firstRow = rows[0] ?? {};
    const countEntry =
      Object.entries(firstRow).find(([key, value]) => {
        return /count|total|number|employees?/i.test(key) && value !== null && value !== undefined;
      }) ??
      Object.entries(firstRow).find(([, value]) => {
        if (typeof value === "number" || typeof value === "bigint") {
          return true;
        }

        if (typeof value === "string") {
          return /^\d+(?:\.\d+)?$/.test(value);
        }

        return false;
      });

    if (countEntry) {
      const [, value] = countEntry;
      return `There are ${String(value)} matching employee record${String(value) === "1" ? "" : "s"}.`;
    }

    return `I found ${rowCount} matching result${rowCount === 1 ? "" : "s"}.`;
  }

  return `I found ${rowCount} matching employee record${rowCount === 1 ? "" : "s"}.`;
}

export interface EmployeeQueryResult {
  answer: string;
  sql: string;
  rowCount: number;
  rows: Record<string, unknown>[];
  columns: string[];
}

export async function runEmployeeQuery(question: string): Promise<EmployeeQueryResult> {
  const sanitizedQuestion = sanitizeEmployeeQuestion(question);

  if (!sanitizedQuestion) {
    throw new Error("A non-empty employee question is required.");
  }

  if (!isEmployeeQueryCandidate(sanitizedQuestion)) {
    throw new Error("This does not look like an employee data query.");
  }

  const geminiResult = await generateEmployeeSql(sanitizedQuestion);
  const validatedSql = validateEmployeeSql(geminiResult.sql, DEFAULT_MAX_ROWS);

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(validatedSql.sql);
  const columns = rows.length > 0 ? Object.keys(rows[0] as Record<string, unknown>) : [];

  return {
    answer: buildSummary(sanitizedQuestion, rows.length, rows),
    sql: validatedSql.sql,
    rowCount: rows.length,
    rows,
    columns,
  };
}

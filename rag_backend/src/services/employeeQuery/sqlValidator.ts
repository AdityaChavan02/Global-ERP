import { EMPLOYEE_COLUMNS, EMPLOYEE_TABLE_NAME } from "./employeeSchemaContext";

const MAX_ROW_LIMIT = 50;

const FORBIDDEN_KEYWORDS = [
  "insert",
  "update",
  "delete",
  "drop",
  "alter",
  "truncate",
  "create",
  "grant",
  "revoke",
  "merge",
  "copy",
  "execute",
  "call",
  "attach",
  "detach",
  "vacuum",
  "pragma",
  "analyze",
  "refresh",
  "comment",
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function unwrapSql(sql: string): string {
  const trimmed = sql.trim();
  const fenceMatch = trimmed.match(/^```(?:sql)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) {
    return fenceMatch[1].trim();
  }

  return trimmed;
}

function stripSingleQuotedStrings(sql: string): string {
  let result = "";
  let index = 0;

  while (index < sql.length) {
    const char = sql[index];
    if (char !== "'") {
      result += char;
      index += 1;
      continue;
    }

    result += "''";
    index += 1;

    while (index < sql.length) {
      const current = sql[index];
      if (current === "'" && sql[index + 1] === "'") {
        index += 2;
        continue;
      }

      if (current === "'") {
        index += 1;
        break;
      }

      index += 1;
    }
  }

  return result;
}

function replaceOutsideStringLiterals(sql: string, replacer: (segment: string) => string): string {
  let result = "";
  let index = 0;

  while (index < sql.length) {
    const char = sql[index];
    if (char === "'") {
      const start = index;
      index += 1;

      while (index < sql.length) {
        if (sql[index] === "'" && sql[index + 1] === "'") {
          index += 2;
          continue;
        }

        if (sql[index] === "'") {
          index += 1;
          break;
        }

        index += 1;
      }

      result += sql.slice(start, index);
      continue;
    }

    const start = index;
    while (index < sql.length && sql[index] !== "'") {
      index += 1;
    }

    result += replacer(sql.slice(start, index));
  }

  return result;
}

function normalizeEmployeeIdentifiers(sql: string): string {
  const replacementColumns = [...EMPLOYEE_COLUMNS].sort((a, b) => b.length - a.length);

  return replaceOutsideStringLiterals(sql, (segment) => {
    let normalized = segment.replace(
      /\bfrom\s+(?:"Employee"|employee|Employee)\b/gi,
      'FROM "Employee"'
    );

    normalized = normalized.replace(
      /\bjoin\s+(?:"Employee"|employee|Employee)\b/gi,
      'JOIN "Employee"'
    );

    for (const column of replacementColumns) {
      const columnPattern = new RegExp(`(?<!")\\b${escapeRegExp(column)}\\b(?!")`, "g");
      normalized = normalized.replace(columnPattern, `"${column}"`);
    }

    return normalized;
  });
}

function clampLimit(sql: string, maxRows: number): string {
  const limitPattern = /\blimit\s+(\d+)\b/i;
  const match = sql.match(limitPattern);

  if (!match) {
    return `${sql} LIMIT ${maxRows}`;
  }

  const currentLimit = Number(match[1]);
  if (Number.isNaN(currentLimit)) {
    throw new Error("The generated SQL contains an invalid LIMIT clause.");
  }

  const safeLimit = Math.min(currentLimit, maxRows);
  return sql.replace(limitPattern, `LIMIT ${safeLimit}`);
}

export interface ValidatedEmployeeSql {
  sql: string;
}

export function validateEmployeeSql(inputSql: string, maxRows = MAX_ROW_LIMIT): ValidatedEmployeeSql {
  const unwrapped = unwrapSql(inputSql).replace(/;+\s*$/g, "").trim();

  if (!unwrapped) {
    throw new Error("Gemini did not return a SQL statement.");
  }

  if (unwrapped.length > 4000) {
    throw new Error("Generated SQL is too long to execute safely.");
  }

  if (/[;]/.test(unwrapped)) {
    throw new Error("Multiple SQL statements are not allowed.");
  }

  if (/--|\/\*|\*\//.test(unwrapped)) {
    throw new Error("SQL comments are not allowed.");
  }

  const stripped = stripSingleQuotedStrings(unwrapped);

  if (!/^\s*select\b/i.test(unwrapped)) {
    throw new Error("Only SELECT queries are allowed.");
  }

  if ((stripped.match(/\bselect\b/gi) ?? []).length !== 1) {
    throw new Error("Nested SELECT statements are not allowed.");
  }

  if (/\bwith\b/i.test(stripped)) {
    throw new Error("CTEs are not allowed.");
  }

  if (new RegExp(`\\b(${FORBIDDEN_KEYWORDS.join("|")})\\b`, "i").test(stripped)) {
    throw new Error("Only read-only queries are allowed.");
  }

  if (/\b(join|union|intersect|except)\b/i.test(stripped)) {
    throw new Error("Joins and set operations are not allowed.");
  }

  let normalized = normalizeEmployeeIdentifiers(unwrapped);

  if (!/\bfrom\s+(?:"Employee"|Employee|employee)(?:\s|$)/i.test(normalized)) {
    throw new Error(`The query must read from the "${EMPLOYEE_TABLE_NAME}" table.`);
  }

  normalized = clampLimit(normalized, maxRows);

  return {
    sql: normalized,
  };
}

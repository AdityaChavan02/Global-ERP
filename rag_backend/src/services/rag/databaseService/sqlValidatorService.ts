import prisma from "../../../prisma/client";

export function validateAndSanitizeSQL(sql: string): { isValid: boolean, sanitizedSql: string, error?: string } {
  if (!sql || sql.trim() === "" || sql.trim() === ":") {
    return { isValid: false, sanitizedSql: "", error: "Empty or invalid SQL." };
  }

  // Ensure it actually looks like a SELECT or WITH statement
  const upperSql = sql.trim().toUpperCase();
  if (!upperSql.startsWith("SELECT") && !upperSql.startsWith("WITH")) {
    return { isValid: false, sanitizedSql: sql, error: "Only SELECT queries are allowed." };
  }

  const dangerousKeywords = [
    "INSERT", "UPDATE", "DELETE", "DROP", "ALTER", "TRUNCATE",
    "GRANT", "REVOKE", "COMMIT", "ROLLBACK", "EXEC", "EXECUTE"
  ];

  for (const keyword of dangerousKeywords) {
    const regex = new RegExp(`\\b${keyword}\\b`, "i");
    if (regex.test(sql)) {
      return { isValid: false, sanitizedSql: sql, error: `Forbidden keyword detected: ${keyword}` };
    }
  }

  return {
    isValid: true,
    sanitizedSql: sql,
  };
}

export async function executeSQL(sql: string): Promise<any[]> {
  try {
    const result = await prisma.$queryRawUnsafe(sql);
    if (Array.isArray(result)) {
      return result;
    }
    return [result];
  } catch (error) {
    console.error("[sqlValidatorService] SQL Execution Error:", error);
    throw error;
  }
}

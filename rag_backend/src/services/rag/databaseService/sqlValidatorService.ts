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

  // Credentials and session secrets are never readable through generated SQL.
  if (/password|refresh_?token|"?RefreshToken"?|api_?key|secret|pg_read|pg_ls|lo_import|dblink|copy\s/i.test(sql)) {
    return { isValid: false, sanitizedSql: sql, error: "Query touches restricted data." };
  }

  return {
    isValid: true,
    sanitizedSql: sql,
  };
}

export async function executeSQL(sql: string): Promise<any[]> {
  try {
    // Generated SQL runs read-only with a hard time limit, whatever the keyword filter missed.
    const result = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
      await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '5s'");
      return tx.$queryRawUnsafe(sql);
    });
    if (Array.isArray(result)) {
      return result;
    }
    return [result];
  } catch (error) {
    console.error("[sqlValidatorService] SQL Execution Error:", error);
    throw error;
  }
}

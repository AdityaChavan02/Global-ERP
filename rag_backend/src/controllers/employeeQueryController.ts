import { Request, Response } from "express";
import { AuthRequest } from "../middleware/authMiddleware";
import {
  isPrivilegedEmployeeDepartment,
} from "../services/rag/databaseService/queryAnalyzer";
import { orchestrateHybridQuery } from "../services/rag/databaseService/queryOrchestratorService";

(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

/**
 * POST /api/employee-query
 * Auth-protected endpoint (HR/Admin departments only).
 * Delegates to the Hybrid RAG orchestrator and returns a structured answer.
 */
export const handleEmployeeQuery = async (req: Request, res: Response) => {
  try {
    const authReq = req as AuthRequest;
    const departmentId = authReq.user?.department_id as string | undefined;

    // Privilege check: restrict to HR, Admin, Procurement, and Export departments
    if (!isPrivilegedEmployeeDepartment(departmentId)) {
      return res.status(403).json({
        message: "Data queries are available to HR, Admin, Procurement, and Export users only.",
      });
    }

    const question = req.body?.question || req.body?.query;

    if (!question || typeof question !== "string" || question.trim().length === 0) {
      return res.status(400).json({
        message: "A non-empty 'question' or 'query' string is required.",
      });
    }

    const result = await orchestrateHybridQuery({
      query: question.trim(),
      departmentId,
    });

    let fullAnswer = result.answer || "";
    if (result.answerStream) {
      for await (const chunk of result.answerStream) {
        if (chunk.type === "chunk") {
          fullAnswer += chunk.text;
        }
      }
    }

    const questionLower = (question || "").toLowerCase();
    const wantsTable = /(export|table|report|format|excel|csv|grid|spreadsheet|database)/.test(questionLower);

    const rows = wantsTable ? (result.pipeline.database.rows || []) : [];
    const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

    return res.status(200).json({
      answer: fullAnswer,
      sql: result.pipeline.database.sql || "",
      rowCount: result.pipeline.database.rowCount || 0,
      rows: rows,
      columns: columns
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to run employee query";
    console.error("Employee query error:", error);

    return res.status(500).json({
      message,
    });
  }
};

/**
 * Checks whether a department ID represents a privileged (HR/Admin) department.
 * The check is lenient - it looks for "hr" or "admin" anywhere in the normalized ID.
 */
function isPrivilegedDepartment(departmentId?: string | null): boolean {
  if (!departmentId) return false;
  const normalized = departmentId.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return normalized.includes("admin") || normalized.includes("hr");
}

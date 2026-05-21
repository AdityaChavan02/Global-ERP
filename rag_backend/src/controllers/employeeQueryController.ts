import { Request, Response } from "express";
import { AuthRequest } from "../middleware/authMiddleware";
import {
  isPrivilegedEmployeeDepartment,
  sanitizeEmployeeQuestion,
} from "../services/employeeQuery/inputSanitizer";
import { runEmployeeQuery } from "../services/employeeQuery/employeeQueryService";

export const handleEmployeeQuery = async (req: Request, res: Response) => {
  try {
    const authReq = req as AuthRequest;
    const departmentId = authReq.user?.department_id as string | undefined;

    if (!isPrivilegedEmployeeDepartment(departmentId)) {
      return res.status(403).json({
        message: "Employee queries are available to HR and Admin users only.",
      });
    }

    const question = sanitizeEmployeeQuestion(req.body?.question);
    if (!question) {
      return res.status(400).json({
        message: "question is required",
      });
    }

    const result = await runEmployeeQuery(question);

    return res.status(200).json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to run employee query";
    console.error("Employee query error:", error);

    if (
      message.includes("does not look like an employee data query") ||
      message.includes("Only SELECT queries are allowed") ||
      message.includes("Nested SELECT statements are not allowed") ||
      message.includes("CTEs are not allowed") ||
      message.includes("Joins and set operations are not allowed") ||
      message.includes("SQL comments are not allowed") ||
      message.includes("Multiple SQL statements are not allowed") ||
      message.includes("Generated SQL is too long to execute safely") ||
      message.includes("invalid LIMIT clause") ||
      message.includes("must read from the") ||
      message.includes("did not return a SQL statement")
    ) {
      return res.status(422).json({
        message,
      });
    }

    if (message.includes("GEMINI_API_KEY is not configured")) {
      return res.status(503).json({
        message: "Employee AI query is not configured yet. Add GEMINI_API_KEY to enable it.",
      });
    }

    return res.status(500).json({
      message,
    });
  }
};

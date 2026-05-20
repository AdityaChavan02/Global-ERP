import express from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import {
  createSession,
  listSessions,
  getSessionMessages,
  createMessage,
  updateSession,
  deleteSession,
} from "../controllers/chatController";

const router = express.Router();

// All routes require authentication
router.use(authMiddleware);

// ──────────────────────────────────────────────────────────────────────────────
// CHAT SESSION ROUTES
// ──────────────────────────────────────────────────────────────────────────────

// POST /api/chat/sessions - Create new chat session
// Body: { title?: string, department_id?: string }
// Response: { message: string, session: ChatSession }
router.post("/sessions", createSession);

// GET /api/chat/sessions - List all sessions for logged-in user
// Response: { message: string, sessions: ChatSession[] }
router.get("/sessions", listSessions);

// PATCH /api/chat/sessions/:sessionId - Update session (status, title)
// Body: { status?: "active"|"closed"|"archived", title?: string }
// Response: { message: string, session: ChatSession }
router.patch("/sessions/:sessionId", updateSession);

// DELETE /api/chat/sessions/:sessionId - Delete session
// Response: { message: string }
router.delete("/sessions/:sessionId", deleteSession);

// ──────────────────────────────────────────────────────────────────────────────
// MESSAGE ROUTES
// ──────────────────────────────────────────────────────────────────────────────

// GET /api/chat/sessions/:sessionId/messages - Get all messages in session
// Response: { message: string, messages: Message[] }
router.get("/sessions/:sessionId/messages", getSessionMessages);

// POST /api/chat/sessions/:sessionId/messages - Create/save a message
// Body: {
//   role: "user" | "assistant" | "system" | "tool",
//   content: {
//     type: string,
//     content: [
//       { type: "text", data: string } |
//       { type: "table", data: { headers: string[], rows: string[][] } } |
//       { type: "image", url: string }
//     ]
//   }
// }
// Response: { message: string, data: Message }
router.post("/sessions/:sessionId/messages", createMessage);

export default router;

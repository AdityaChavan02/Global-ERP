import express from "express";
import {
  createChatSession,
  getUserChatSessions,
  getChatSession,
  addMessage,
  updateChatSession,
  closeChatSession,
  deleteChatSession,
  getDepartmentChatHistory,
} from "../controllers/chatController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";

const router = express.Router();

// Chat Session routes
router.post("/chat/sessions", authMiddleware, requireAuth, createChatSession);
router.get("/chat/sessions/user/:user_id", authMiddleware, requireAuth, getUserChatSessions);
router.get("/chat/sessions/:session_id", authMiddleware, requireAuth, getChatSession);
router.put("/chat/sessions/:session_id", authMiddleware, requireAuth, updateChatSession);
router.put("/chat/sessions/:session_id/close", authMiddleware, requireAuth, closeChatSession);
router.delete("/chat/sessions/:session_id", authMiddleware, requireAuth, deleteChatSession);

// Message routes
router.post("/chat/messages", authMiddleware, requireAuth, addMessage);

// Department chat history
router.get("/chat/department/:department_id/history", authMiddleware, requireAuth, getDepartmentChatHistory);

export default router;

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

const router = express.Router();

// Chat Session routes
router.post("/chat/sessions", createChatSession);
router.get("/chat/sessions/user/:user_id", getUserChatSessions);
router.get("/chat/sessions/:session_id", getChatSession);
router.put("/chat/sessions/:session_id", updateChatSession);
router.put("/chat/sessions/:session_id/close", closeChatSession);
router.delete("/chat/sessions/:session_id", deleteChatSession);

// Message routes
router.post("/chat/messages", addMessage);

// Department chat history
router.get("/chat/department/:department_id/history", getDepartmentChatHistory);

export default router;

import { Request, Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";

// ──────────────────────────────────────────────────────────────────────────────
// MESSAGE CONTENT VALIDATION
// ──────────────────────────────────────────────────────────────────────────────

interface ContentBlock {
  type: "text" | "table" | "image";
  data?: any;
  url?: string;
}

interface MessageContent {
  type: string;
  content: ContentBlock[];
}

const validateMessageContent = (content: any): boolean => {
  if (!content || typeof content !== "object") return false;
  if (!content.type || typeof content.type !== "string") return false;
  if (!Array.isArray(content.content)) return false;

  // Validate each content block
  for (const block of content.content) {
    if (!block.type) return false;

    if (block.type === "text") {
      if (!block.data || typeof block.data !== "string") return false;
    } else if (block.type === "table") {
      if (!block.data || !Array.isArray(block.data.headers) || !Array.isArray(block.data.rows)) {
        return false;
      }
    } else if (block.type === "image") {
      if (!block.url || typeof block.url !== "string") return false;
    }
  }

  return true;
};

// ──────────────────────────────────────────────────────────────────────────────
// 1. CREATE CHAT SESSION
// ──────────────────────────────────────────────────────────────────────────────

export const createSession = async (req: AuthRequest, res: Response) => {
  try {
    const { title, department_id } = req.body;
    const user_id = req.user?.id;

    if (!user_id) {
      return res.status(401).json({ message: "Unauthorized: No user ID" });
    }

    const session = await prisma.chatSession.create({
      data: {
        user_id,
        title: title || `Chat ${new Date().toLocaleString()}`,
        department_id: department_id || null,
        status: "active",
      },
    });

    return res.status(201).json({
      message: "Chat session created",
      session,
    });
  } catch (error) {
    console.error("Create session error:", error);
    return res.status(500).json({ message: "Failed to create chat session" });
  }
};

// ──────────────────────────────────────────────────────────────────────────────
// 2. LIST USER CHAT SESSIONS
// ──────────────────────────────────────────────────────────────────────────────

export const listSessions = async (req: AuthRequest, res: Response) => {
  try {
    const user_id = req.user?.id;

    if (!user_id) {
      return res.status(401).json({ message: "Unauthorized: No user ID" });
    }

    const sessions = await prisma.chatSession.findMany({
      where: {
        user_id,
      },
      orderBy: {
        created_at: "desc",
      },
      select: {
        id: true,
        title: true,
        status: true,
        created_at: true,
        updated_at: true,
        department_id: true,
        started_at: true,
        ended_at: true,
      },
    });

    return res.status(200).json({
      message: "Sessions retrieved",
      sessions,
    });
  } catch (error) {
    console.error("List sessions error:", error);
    return res.status(500).json({ message: "Failed to list chat sessions" });
  }
};

// ──────────────────────────────────────────────────────────────────────────────
// 3. GET SESSION MESSAGES
// ──────────────────────────────────────────────────────────────────────────────

export const getSessionMessages = async (req: AuthRequest, res: Response) => {
  try {
    const { sessionId } = req.params;
    const user_id = req.user?.id;

    if (!user_id) {
      return res.status(401).json({ message: "Unauthorized: No user ID" });
    }

    const session_id = parseInt(sessionId as string, 10);
    if (isNaN(session_id)) {
      return res.status(400).json({ message: "Invalid session ID" });
    }

    // Verify user owns this session
    const session = await prisma.chatSession.findUnique({
      where: { id: session_id },
    });

    if (!session || session.user_id !== user_id) {
      return res.status(403).json({ message: "Access denied: Session not found or unauthorized" });
    }

    const messages = await prisma.message.findMany({
      where: {
        session_id,
      },
      orderBy: {
        created_at: "asc",
      },
    });

    return res.status(200).json({
      message: "Messages retrieved",
      messages,
    });
  } catch (error) {
    console.error("Get session messages error:", error);
    return res.status(500).json({ message: "Failed to retrieve messages" });
  }
};

// ──────────────────────────────────────────────────────────────────────────────
// 4. CREATE MESSAGE (SAVE TO DB)
// ──────────────────────────────────────────────────────────────────────────────

export const createMessage = async (req: AuthRequest, res: Response) => {
  try {
    const { sessionId } = req.params;
    const { role, content } = req.body;
    const user_id = req.user?.id;

    if (!user_id) {
      return res.status(401).json({ message: "Unauthorized: No user ID" });
    }

    // Validate sessionId
    const session_id = parseInt(sessionId as string, 10);
    if (isNaN(session_id)) {
      return res.status(400).json({ message: "Invalid session ID" });
    }

    // Validate role
    const validRoles = ["user", "assistant", "system", "tool"];
    if (!role || !validRoles.includes(role)) {
      return res.status(400).json({ message: `Invalid role. Must be one of: ${validRoles.join(", ")}` });
    }

    // Validate content
    if (!validateMessageContent(content)) {
      return res.status(400).json({
        message: "Invalid content structure. Must have type and content array with valid blocks",
      });
    }

    // Verify session exists and belongs to user
    const session = await prisma.chatSession.findUnique({
      where: { id: session_id },
    });

    if (!session || session.user_id !== user_id) {
      return res.status(403).json({ message: "Access denied: Session not found or unauthorized" });
    }

    // Create message
    const message = await prisma.message.create({
      data: {
        session_id,
        role,
        content, // Stored as JSON in DB
      },
    });

    return res.status(201).json({
      message: "Message created",
      data: message,
    });
  } catch (error) {
    console.error("Create message error:", error);
    return res.status(500).json({ message: "Failed to create message" });
  }
};

// ──────────────────────────────────────────────────────────────────────────────
// 5. UPDATE SESSION (close/archive)
// ──────────────────────────────────────────────────────────────────────────────

export const updateSession = async (req: AuthRequest, res: Response) => {
  try {
    const { sessionId } = req.params;
    const { status, title } = req.body;
    const user_id = req.user?.id;

    if (!user_id) {
      return res.status(401).json({ message: "Unauthorized: No user ID" });
    }

    const session_id = parseInt(sessionId as string, 10);
    if (isNaN(session_id)) {
      return res.status(400).json({ message: "Invalid session ID" });
    }

    // Verify ownership
    const session = await prisma.chatSession.findUnique({
      where: { id: session_id },
    });

    if (!session || session.user_id !== user_id) {
      return res.status(403).json({ message: "Access denied" });
    }

    // Validate status
    const validStatuses = ["active", "closed", "archived"];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ message: `Invalid status. Must be one of: ${validStatuses.join(", ")}` });
    }

    const updated = await prisma.chatSession.update({
      where: { id: session_id },
      data: {
        status: status || undefined,
        title: title || undefined,
        ended_at: status === "closed" ? new Date() : undefined,
      },
    });

    return res.status(200).json({
      message: "Session updated",
      session: updated,
    });
  } catch (error) {
    console.error("Update session error:", error);
    return res.status(500).json({ message: "Failed to update session" });
  }
};

// ──────────────────────────────────────────────────────────────────────────────
// 6. DELETE SESSION (only if user owns it)
// ──────────────────────────────────────────────────────────────────────────────

export const deleteSession = async (req: AuthRequest, res: Response) => {
  try {
    const { sessionId } = req.params;
    const user_id = req.user?.id;

    if (!user_id) {
      return res.status(401).json({ message: "Unauthorized: No user ID" });
    }

    const session_id = parseInt(sessionId as string, 10);
    if (isNaN(session_id)) {
      return res.status(400).json({ message: "Invalid session ID" });
    }

    // Verify ownership before delete
    const session = await prisma.chatSession.findUnique({
      where: { id: session_id },
    });

    if (!session || session.user_id !== user_id) {
      return res.status(403).json({ message: "Access denied" });
    }

    // Delete session (messages cascade delete via FK)
    await prisma.chatSession.delete({
      where: { id: session_id },
    });

    return res.status(200).json({
      message: "Session deleted successfully",
    });
  } catch (error) {
    console.error("Delete session error:", error);
    return res.status(500).json({ message: "Failed to delete session" });
  }
};

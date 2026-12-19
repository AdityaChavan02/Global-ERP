import { Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";

// Never return password_hash or other credential fields with a chat session.
const SAFE_USER = { select: { id: true, username: true, email: true, employee_id: true, department_id: true, role: true } };

const isAdmin = (req: AuthRequest) => req.user?.role === "ADMIN";

// Returns the session only if the caller owns it (or is an admin); otherwise null, so callers answer 404.
const findOwnedSession = async (req: AuthRequest, sessionId: number) => {
  const session = await prisma.chatSession.findUnique({ where: { id: sessionId }, select: { id: true, user_id: true } });
  if (!session) return null;
  return session.user_id === req.user.id || isAdmin(req) ? session : null;
};

const parseId = (value: unknown) => {
  const id = parseInt(String(value), 10);
  return Number.isNaN(id) || id <= 0 ? null : id;
};

// Create a new chat session for the logged-in user
export const createChatSession = async (req: AuthRequest, res: Response) => {
  try {
    const { department_id, title } = req.body;

    const session = await prisma.chatSession.create({
      data: {
        user_id: req.user.id,
        department_id: department_id || null,
        title: title || `Chat - ${new Date().toLocaleDateString()}`,
        status: "active",
      },
      include: {
        user: SAFE_USER,
        messages: true,
      },
    });

    res.status(201).json(session);
  } catch (error) {
    console.error("Error creating chat session:", error);
    res.status(500).json({ error: "We couldn't create chat session just now. Please try again." });
  }
};

// Get all chat sessions for a user (only your own, unless admin)
export const getUserChatSessions = async (req: AuthRequest, res: Response) => {
  try {
    const userId = parseId(req.params.user_id);

    if (!userId) {
      res.status(400).json({ error: "valid user_id is required" });
      return;
    }
    if (userId !== req.user.id && !isAdmin(req)) {
      res.status(403).json({ error: "You can only view your own chat sessions" });
      return;
    }

    const sessions = await prisma.chatSession.findMany({
      where: {
        user_id: userId,
      },
      include: {
        messages: true,
        department: true,
      },
      orderBy: {
        created_at: "desc",
      },
    });

    res.json(sessions);
  } catch (error) {
    console.error("Error fetching chat sessions:", error);
    res.status(500).json({ error: "We couldn't load chat sessions just now. Please try again in a moment." });
  }
};

// Get a specific chat session with messages
export const getChatSession = async (req: AuthRequest, res: Response) => {
  try {
    const sessionId = parseId(req.params.session_id);

    if (!sessionId) {
      res.status(400).json({ error: "valid session_id is required" });
      return;
    }
    if (!(await findOwnedSession(req, sessionId))) {
      res.status(404).json({ error: "We couldn't find chat session. It may have been moved or removed." });
      return;
    }

    const session = await prisma.chatSession.findUnique({
      where: {
        id: sessionId,
      },
      include: {
        messages: {
          orderBy: {
            created_at: "asc",
          },
        },
        user: SAFE_USER,
        department: true,
      },
    });

    res.json(session);
  } catch (error) {
    console.error("Error fetching chat session:", error);
    res.status(500).json({ error: "We couldn't load chat session just now. Please try again in a moment." });
  }
};

// Add a message to a chat session you own
export const addMessage = async (req: AuthRequest, res: Response) => {
  try {
    const { session_id, role, content } = req.body;
    const sessionId = parseId(session_id);

    if (!sessionId || !role || !content) {
      res.status(400).json({ error: "session_id, role, and content are required" });
      return;
    }
    if (!(await findOwnedSession(req, sessionId))) {
      res.status(404).json({ error: "We couldn't find chat session. It may have been moved or removed." });
      return;
    }

    const message = await prisma.message.create({
      data: {
        session_id: sessionId,
        role,
        content: typeof content === "string" ? { text: content } : content,
      },
    });

    res.status(201).json(message);
  } catch (error) {
    console.error("Error adding message:", error);
    res.status(500).json({ error: "We couldn't add message just now. Please try again." });
  }
};

// Update chat session (title, status)
export const updateChatSession = async (req: AuthRequest, res: Response) => {
  try {
    const sessionId = parseId(req.params.session_id);

    if (!sessionId) {
      res.status(400).json({ error: "valid session_id is required" });
      return;
    }
    if (!(await findOwnedSession(req, sessionId))) {
      res.status(404).json({ error: "We couldn't find chat session. It may have been moved or removed." });
      return;
    }

    const { title, status } = req.body;

    const session = await prisma.chatSession.update({
      where: {
        id: sessionId,
      },
      data: {
        ...(title && { title }),
        ...(status && { status }),
      },
      include: {
        messages: true,
      },
    });

    res.json(session);
  } catch (error) {
    console.error("Error updating chat session:", error);
    res.status(500).json({ error: "We couldn't update chat session just now. Please try again." });
  }
};

// Close a chat session
export const closeChatSession = async (req: AuthRequest, res: Response) => {
  try {
    const sessionId = parseId(req.params.session_id);

    if (!sessionId) {
      res.status(400).json({ error: "valid session_id is required" });
      return;
    }
    if (!(await findOwnedSession(req, sessionId))) {
      res.status(404).json({ error: "We couldn't find chat session. It may have been moved or removed." });
      return;
    }

    const session = await prisma.chatSession.update({
      where: {
        id: sessionId,
      },
      data: {
        status: "closed",
        ended_at: new Date(),
      },
    });

    res.json(session);
  } catch (error) {
    console.error("Error closing chat session:", error);
    res.status(500).json({ error: "We couldn't close chat session." });
  }
};

// Delete a chat session and all its messages
export const deleteChatSession = async (req: AuthRequest, res: Response) => {
  try {
    const sessionId = parseId(req.params.session_id);

    if (!sessionId) {
      res.status(400).json({ error: "valid session_id is required" });
      return;
    }
    if (!(await findOwnedSession(req, sessionId))) {
      res.status(404).json({ error: "We couldn't find chat session. It may have been moved or removed." });
      return;
    }

    // Messages will be deleted automatically due to onDelete: Cascade
    await prisma.chatSession.delete({
      where: {
        id: sessionId,
      },
    });

    res.json({ message: "Chat session removed." });
  } catch (error) {
    console.error("Error deleting chat session:", error);
    res.status(500).json({ error: "We couldn't remove chat session just now. Please try again." });
  }
};

// Get chat history for a department (your own department, unless admin)
export const getDepartmentChatHistory = async (req: AuthRequest, res: Response) => {
  try {
    const departmentId = req.params.department_id as string;

    if (!departmentId) {
      res.status(400).json({ error: "department_id is required" });
      return;
    }
    if (departmentId !== req.user.department_id && !isAdmin(req)) {
      res.status(403).json({ error: "You can only view your own department's chat history" });
      return;
    }

    const sessions = await prisma.chatSession.findMany({
      where: {
        department_id: departmentId,
      },
      include: {
        messages: true,
        user: SAFE_USER,
      },
      orderBy: {
        created_at: "desc",
      },
    });

    res.json(sessions);
  } catch (error) {
    console.error("Error fetching department chat history:", error);
    res.status(500).json({ error: "We couldn't load department chat history just now. Please try again in a moment." });
  }
};

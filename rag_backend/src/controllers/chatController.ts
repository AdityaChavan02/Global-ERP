import { Request, Response } from "express";
import prisma from "../prisma/client";

// Create a new chat session
export const createChatSession = async (req: Request, res: Response) => {
  try {
    const { user_id, department_id, title } = req.body;

    if (!user_id) {
      res.status(400).json({ error: "user_id is required" });
      return;
    }

    const session = await prisma.chatSession.create({
      data: {
        user_id,
        department_id: department_id || null,
        title: title || `Chat - ${new Date().toLocaleDateString()}`,
        status: "active",
      },
      include: {
        user: true,
        messages: true,
      },
    });

    res.status(201).json(session);
  } catch (error) {
    console.error("Error creating chat session:", error);
    res.status(500).json({ error: "Failed to create chat session" });
  }
};

// Get all chat sessions for a user
export const getUserChatSessions = async (req: Request, res: Response) => {
  try {
    const userId = parseInt(req.params.user_id as string, 10);

    if (!userId || isNaN(userId)) {
      res.status(400).json({ error: "valid user_id is required" });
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
    res.status(500).json({ error: "Failed to fetch chat sessions" });
  }
};

// Get a specific chat session with messages
export const getChatSession = async (req: Request, res: Response) => {
  try {
    const sessionId = parseInt(req.params.session_id as string, 10);

    if (!sessionId || isNaN(sessionId)) {
      res.status(400).json({ error: "valid session_id is required" });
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
        user: true,
        department: true,
      },
    });

    if (!session) {
      res.status(404).json({ error: "Chat session not found" });
      return;
    }

    res.json(session);
  } catch (error) {
    console.error("Error fetching chat session:", error);
    res.status(500).json({ error: "Failed to fetch chat session" });
  }
};

// Add a message to a chat session
export const addMessage = async (req: Request, res: Response) => {
  try {
    const { session_id, role, content } = req.body;

    if (!session_id || !role || !content) {
      res.status(400).json({ error: "session_id, role, and content are required" });
      return;
    }

    const message = await prisma.message.create({
      data: {
        session_id: parseInt(session_id, 10),
        role,
        content: typeof content === "string" ? { text: content } : content,
      },
    });

    res.status(201).json(message);
  } catch (error) {
    console.error("Error adding message:", error);
    res.status(500).json({ error: "Failed to add message" });
  }
};

// Update chat session (title, status)
export const updateChatSession = async (req: Request, res: Response) => {
  try {
    const sessionId = parseInt(req.params.session_id as string, 10);

    if (!sessionId || isNaN(sessionId)) {
      res.status(400).json({ error: "valid session_id is required" });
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
    res.status(500).json({ error: "Failed to update chat session" });
  }
};

// Close a chat session
export const closeChatSession = async (req: Request, res: Response) => {
  try {
    const sessionId = parseInt(req.params.session_id as string, 10);

    if (!sessionId || isNaN(sessionId)) {
      res.status(400).json({ error: "valid session_id is required" });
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
    res.status(500).json({ error: "Failed to close chat session" });
  }
};

// Delete a chat session and all its messages
export const deleteChatSession = async (req: Request, res: Response) => {
  try {
    const sessionId = parseInt(req.params.session_id as string, 10);

    if (!sessionId || isNaN(sessionId)) {
      res.status(400).json({ error: "valid session_id is required" });
      return;
    }

    // Messages will be deleted automatically due to onDelete: Cascade
    await prisma.chatSession.delete({
      where: {
        id: sessionId,
      },
    });

    res.json({ message: "Chat session deleted successfully" });
  } catch (error) {
    console.error("Error deleting chat session:", error);
    res.status(500).json({ error: "Failed to delete chat session" });
  }
};

// Get chat history for department
export const getDepartmentChatHistory = async (req: Request, res: Response) => {
  try {
    const departmentId = req.params.department_id as string;

    if (!departmentId) {
      res.status(400).json({ error: "department_id is required" });
      return;
    }

    const sessions = await prisma.chatSession.findMany({
      where: {
        department_id: departmentId,
      },
      include: {
        messages: true,
        user: true,
      },
      orderBy: {
        created_at: "desc",
      },
    });

    res.json(sessions);
  } catch (error) {
    console.error("Error fetching department chat history:", error);
    res.status(500).json({ error: "Failed to fetch department chat history" });
  }
};

import { Request, Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";

// Shape returned when the row cannot be read (e.g. a schema column not yet
// migrated on this environment). Keeps the AI-personalization and
// theme-sync callers working on sane defaults rather than a 500.
const DEFAULT_PERSONALIZATION = {
  base_style: "Default",
  warm: "Default",
  enthusiastic: "Default",
  headers_and_lists: "Default",
  emoji: "Default",
  fast_answers: true,
  custom_instructions: "",
  nickname: "",
  occupation: "",
  more_about_me: "",
  save_memories: true,
  reference_history: true,
  ui_theme: "globalerp",
};

export const getPersonalization = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const { userId } = req.params;
    const userIdStr = Array.isArray(userId) ? userId[0] : userId;

    let settings = await db.personalization.findUnique({
      where: { user_id: parseInt(userIdStr, 10) }
    });

    if (!settings) {
      // Create default settings if they don't exist
      settings = await db.personalization.create({
        data: { user_id: parseInt(userIdStr, 10) }
      });
    }

    return res.status(200).json(settings);
  } catch (error) {
    console.error("Error fetching personalization:", error);
    return res.status(200).json({ ...DEFAULT_PERSONALIZATION, user_id: Number(req.params.userId) });
  }
};

export const updatePersonalization = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const { userId } = req.params;
    const data = req.body || {};
    const userIdInt = parseInt(Array.isArray(userId) ? userId[0] : userId, 10);

    const allowedKeys = [
      "base_style", "warm", "enthusiastic", "headers_and_lists", "emoji",
      "fast_answers", "custom_instructions", "nickname", "occupation",
      "more_about_me", "save_memories", "reference_history", "ui_theme"
    ];

    const sanitizedData: Record<string, any> = {};
    for (const key of allowedKeys) {
      if (data[key] !== undefined) {
        sanitizedData[key] = data[key];
      }
    }

    try {
      const updated = await db.personalization.upsert({
        where: { user_id: userIdInt },
        update: sanitizedData,
        create: { ...sanitizedData, user_id: userIdInt }
      });
      return res.status(200).json(updated);
    } catch (inner) {
      // A column in `sanitizedData` may not exist on this environment yet
      // (e.g. ui_theme before its migration). Retry without it.
      const { ui_theme: _drop, ...rest } = sanitizedData;
      void _drop;
      const updated = await db.personalization.upsert({
        where: { user_id: userIdInt },
        update: rest,
        create: { ...rest, user_id: userIdInt }
      });
      console.warn("Personalization saved without ui_theme (column not added yet on this environment).");
      return res.status(200).json(updated);
    }
  } catch (error) {
    console.error("Error updating personalization:", error);
    return res.status(500).json({ message: "Server error" });
  }
};

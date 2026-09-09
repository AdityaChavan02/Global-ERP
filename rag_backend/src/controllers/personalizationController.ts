import { Request, Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";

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
    return res.status(500).json({ message: "Server error" });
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

    const updated = await db.personalization.upsert({
      where: { user_id: userIdInt },
      update: sanitizedData,
      create: { ...sanitizedData, user_id: userIdInt }
    });

    return res.status(200).json(updated);
  } catch (error) {
    console.error("Error updating personalization:", error);
    return res.status(500).json({ message: "Server error" });
  }
};

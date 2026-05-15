import { Request, Response } from "express";
import prisma from "../prisma/client";

export const getPersonalization = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const userIdStr = Array.isArray(userId) ? userId[0] : userId;

    let settings = await prisma.personalization.findUnique({
      where: { user_id: parseInt(userIdStr, 10) }
    });

    if (!settings) {
      // Create default settings if they don't exist
      settings = await prisma.personalization.create({
        data: { user_id: parseInt(userIdStr, 10) }
      });
    }

    return res.status(200).json(settings);
  } catch (error) {
    return res.status(500).json({ message: "Server error" });
  }
};

export const updatePersonalization = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const data = req.body;
    const userIdStr = Array.isArray(userId) ? userId[0] : userId;

    const updated = await prisma.personalization.upsert({
      where: { user_id: parseInt(userIdStr, 10) },
      update: data,
      create: { ...data, user_id: parseInt(userIdStr, 10) }
    });

    return res.status(200).json(updated);
  } catch (error) {
    return res.status(500).json({ message: "Server error" });
  }
};

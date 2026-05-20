import { Request, Response } from "express";
import * as bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import prisma from "../prisma/client";

const JWT_SECRET = process.env.JWT_SECRET || "your_very_secret_key_123";

export const loginUser = async (req: Request, res: Response) => {
    try {
        const { email, password } = req.body;
        const user = await prisma.user.findUnique({
            where: { email },
            include: { department: true }
        });

        if (!user || !(await bcrypt.compare(password, user.password_hash))) {
            return res.status(401).json({ message: "Invalid email or password" });
        }

        const accessToken = jwt.sign(
            { id: user.id, email: user.email, employee_id: user.employee_id, department_id: user.department_id },
            JWT_SECRET,
            { expiresIn: "15m" }
        );

        const refreshToken = crypto.randomBytes(40).toString('hex');
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7); // 7 days

        await prisma.refreshToken.create({
            data: { token: refreshToken, user_id: user.id, expires_at: expiresAt }
        });

        res.cookie('access_token', accessToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 15 * 60 * 1000 // 15 mins
        });

        res.cookie('refresh_token', refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
        });

        return res.status(200).json({
            message: "Login successful",
            user: {
                id: user.id,
                employee_id: user.employee_id,
                department_id: user.department_id,
                department_name: user.department?.name ?? null,
                email: user.email,
                name: user.username || user.email.split('@')[0]
            }
        });
    } catch (error) {
        console.error("Login error:", error);
        return res.status(500).json({ message: "Server error" });
    }
};

export const logoutUser = async (req: Request, res: Response) => {
    const refreshToken = req.cookies.refresh_token;
    if (refreshToken) {
        await prisma.refreshToken.deleteMany({ where: { token: refreshToken } });
    }
    res.clearCookie('access_token');
    res.clearCookie('refresh_token');
    return res.status(200).json({ message: "Logged out" });
};

export const refreshUserToken = async (req: Request, res: Response) => {
    const refreshToken = req.cookies.refresh_token;
    if (!refreshToken) {
        return res.status(401).json({ message: "No refresh token" });
    }

    const tokenRecord = await prisma.refreshToken.findUnique({
        where: { token: refreshToken },
        include: { user: { include: { department: true } } }
    });

    if (!tokenRecord || tokenRecord.expires_at < new Date()) {
        if (tokenRecord) {
            await prisma.refreshToken.delete({ where: { id: tokenRecord.id } });
        }
        res.clearCookie('access_token');
        res.clearCookie('refresh_token');
        return res.status(401).json({ message: "Invalid or expired refresh token" });
    }

    // 1. Delete the old refresh token (prevents replay attacks)
    await prisma.refreshToken.delete({ where: { id: tokenRecord.id } });

    // 2. Generate a new access token
    const accessToken = jwt.sign(
        { id: tokenRecord.user.id, email: tokenRecord.user.email, employee_id: tokenRecord.user.employee_id, department_id: tokenRecord.user.department_id },
        JWT_SECRET,
        { expiresIn: "15m" }
    );

    // 3. Generate a NEW refresh token and reset the 7-day clock
    const newRefreshToken = crypto.randomBytes(40).toString('hex');
    const newExpiresAt = new Date();
    newExpiresAt.setDate(newExpiresAt.getDate() + 7);

    await prisma.refreshToken.create({
        data: { token: newRefreshToken, user_id: tokenRecord.user.id, expires_at: newExpiresAt }
    });

    // 4. Send both new tokens back to the browser
    res.cookie('access_token', accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 15 * 60 * 1000 // 15 mins
    });

    res.cookie('refresh_token', newRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    return res.status(200).json({ message: "Token refreshed and rotated" });
};
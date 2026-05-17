import { Request, Response } from "express";
import * as bcrypt from "bcrypt";
import prisma from "../prisma/client";

export const loginUser = async (req: Request, res: Response) => {
    try {
        const { email, password } = req.body;

        const user = await prisma.user.findUnique({
            where: { email }
        });

        if (!user) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const isPasswordValid = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        return res.status(200).json({
            message: "Login successful",
            user: {
                id: user.id,
                employee_id: user.employee_id,
                department_id: user.department_id,
                email: user.email,
                name: user.username || user.email.split('@')[0]
            }
        });

    } catch (error) {
        return res.status(500).json({
            message: "Server error"
        });
    }
};
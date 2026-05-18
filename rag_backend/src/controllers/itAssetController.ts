import { Prisma } from '@prisma/client';
import { Response } from 'express';
import prisma from '../prisma/client';
import { AuthRequest } from '../middleware/authMiddleware';

type AssetInput = {
    assetName?: string;
    assetId?: string;
    dateAssigned?: string;
    dateExpires?: string | null;
    description?: string | null;
};

const normalizeText = (value: unknown) => {
    if (typeof value !== 'string') return '';
    return value.trim();
};

const parseDate = (value: string, fieldName: string) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        throw new Error(`${fieldName} must be a valid date`);
    }
    return date;
};

const getQueryValue = (value: unknown) => {
    if (Array.isArray(value)) return normalizeText(value[0]);
    return normalizeText(value);
};

export const createItAssets = async (req: AuthRequest, res: Response) => {
    try {
        const employeeId = normalizeText(req.body.employeeId);
        const employeeName = normalizeText(req.body.employeeName);
        const assets = Array.isArray(req.body.assets) ? (req.body.assets as AssetInput[]) : [];

        if (!employeeId || !employeeName) {
            return res.status(400).json({ message: 'Employee ID and employee name are required' });
        }

        if (assets.length === 0) {
            return res.status(400).json({ message: 'At least one asset is required' });
        }

        const assetIds = assets.map((asset) => normalizeText(asset.assetId));
        const uniqueAssetIds = new Set(assetIds);
        if (uniqueAssetIds.size !== assetIds.length) {
            return res.status(400).json({ message: 'Each asset ID must be unique in the form' });
        }

        const records = assets.map((asset, index) => {
            const assetName = normalizeText(asset.assetName);
            const assetId = normalizeText(asset.assetId);
            const dateAssigned = normalizeText(asset.dateAssigned);
            const dateExpires = normalizeText(asset.dateExpires);
            const description = normalizeText(asset.description);

            if (!assetName || !assetId || !dateAssigned) {
                throw new Error(`Asset ${index + 1} requires asset name, asset ID, and assigned date`);
            }

            return {
                employeeId,
                employeeName,
                assetName,
                assetId,
                dateAssigned: parseDate(dateAssigned, `Asset ${index + 1} assigned date`),
                dateExpires: dateExpires ? parseDate(dateExpires, `Asset ${index + 1} expiry date`) : null,
                description: description || null,
                createdById: req.user?.id,
            };
        });

        const savedAssets = await prisma.$transaction(
            records.map((record) => prisma.itAsset.create({ data: record }))
        );

        return res.status(201).json({
            message: `${savedAssets.length} asset${savedAssets.length === 1 ? '' : 's'} assigned successfully`,
            assets: savedAssets,
        });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            return res.status(409).json({ message: 'An asset with this asset ID already exists' });
        }

        if (error instanceof Error) {
            return res.status(400).json({ message: error.message });
        }

        return res.status(500).json({ message: 'Unable to save IT asset assignments' });
    }
};

export const listItAssets = async (req: AuthRequest, res: Response) => {
    try {
        const employeeId = getQueryValue(req.query.employeeId);
        const assetId = getQueryValue(req.query.assetId);
        const q = getQueryValue(req.query.q);

        const where: Prisma.ItAssetWhereInput = {};

        if (employeeId) {
            where.employeeId = { contains: employeeId, mode: 'insensitive' };
        }

        if (assetId) {
            where.assetId = { contains: assetId, mode: 'insensitive' };
        }

        if (q) {
            where.OR = [
                { employeeId: { contains: q, mode: 'insensitive' } },
                { employeeName: { contains: q, mode: 'insensitive' } },
                { assetName: { contains: q, mode: 'insensitive' } },
                { assetId: { contains: q, mode: 'insensitive' } },
                { description: { contains: q, mode: 'insensitive' } },
            ];
        }

        const assets = await prisma.itAsset.findMany({
            where,
            orderBy: [{ dateAssigned: 'desc' }, { createdAt: 'desc' }],
        });

        return res.json({ assets });
    } catch (error) {
        return res.status(500).json({ message: 'Unable to fetch IT asset assignments' });
    }
};

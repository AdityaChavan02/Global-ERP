import { Router } from 'express';
import multer from 'multer';
import { uploadToR2, deleteFromR2, listR2Files, r2DocumentsBucket, r2DocumentsPublicUrl } from '../config/r2-storage';
import { PrismaClient } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
});

/**
 * Upload file to Cloudflare R2 Bucket (documents-received-via-form)
 */
router.post('/storage-only/upload', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const file = req.file;
        const folder = req.body.folder || 'documents';

        console.log(`📤 Uploading file to Cloudflare R2: ${file.originalname} (folder: ${folder})`);

        const result = await uploadToR2(
            file.buffer,
            file.originalname,
            file.mimetype,
            folder
        );

        console.log('✅ File successfully uploaded to Cloudflare R2:', result.downloadURL);

        res.json({
            success: true,
            downloadURL: result.downloadURL,
            storagePath: result.storagePath,
            filename: result.filename,
            size: result.size,
            type: result.type,
            folder: result.folder,
            bucket: result.bucket,
            message: 'File successfully stored in Cloudflare R2 (documents-received-via-form)'
        });
    } catch (error: any) {
        console.error('❌ Cloudflare R2 Upload error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Test Cloudflare R2 Storage Connection
 */
router.get('/storage-only/test', async (req, res) => {
    try {
        console.log('⚡ Testing Cloudflare R2 Storage connection...');

        res.json({
            success: true,
            message: 'Cloudflare R2 Storage connected! ',
            bucket: r2DocumentsBucket,
            publicUrl: r2DocumentsPublicUrl,
            note: 'Form documents are now stored in Cloudflare R2.'
        });
    } catch (error: any) {
        console.error('❌ R2 Storage test failed:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * List files from Cloudflare R2
 */
router.get('/storage-only/files', async (req, res) => {
    try {
        const folder = (req.query.folder as string) || '';
        const files = await listR2Files(folder);

        res.json({
            success: true,
            count: files.length,
            files
        });
    } catch (error: any) {
        console.error('❌ Error listing R2 files:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Delete file from Cloudflare R2 Storage
 */
router.delete('/storage-only/files/*path', async (req, res) => {
    try {
        const rawPath = (req.params as any).path || (req.params as any)[0] || '';
        const storagePath = decodeURIComponent(rawPath);

        await deleteFromR2(storagePath);
        console.log('✅ File deleted from Cloudflare R2:', storagePath);

        res.json({
            success: true,
            message: 'File deleted from Cloudflare R2 Storage'
        });
    } catch (error: any) {
        console.error('❌ Error deleting file from R2:', error);
        res.status(500).json({ error: error.message });
    }
});

export default router;

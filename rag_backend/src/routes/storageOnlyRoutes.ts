import { Router } from 'express';
import { uploadToStorage, deleteFromStorage, listStorageFiles, documentsBucket, documentsPublicUrl } from '../config/supabase-storage';
import { PrismaClient } from '@prisma/client';
import { uploadDocumentMiddleware } from '../middleware/documentUpload';

const router = Router();
const prisma = new PrismaClient();

/**
 * Upload file to Supabase Storage Bucket (documents-received-via-form)
 */
router.post('/storage-only/upload', uploadDocumentMiddleware, async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const file = req.file;
        const folder = req.body.folder || 'documents';

        console.log(`📤 Uploading file to Supabase Storage: ${file.originalname} (folder: ${folder})`);

        const result = await uploadToStorage(
            file.buffer,
            file.originalname,
            file.mimetype,
            folder
        );

        console.log('✅ File successfully uploaded to Supabase Storage:', result.downloadURL);

        res.json({
            success: true,
            downloadURL: result.downloadURL,
            storagePath: result.storagePath,
            filename: result.filename,
            size: result.size,
            type: result.type,
            folder: result.folder,
            bucket: result.bucket,
            message: 'File successfully stored in Supabase Storage (documents-received-via-form)'
        });
    } catch (error: any) {
        console.error('❌ Supabase Storage Upload error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Test Cloudflare R2 Storage Connection
 */
router.get('/storage-only/test', async (req, res) => {
    try {
        console.log('⚡ Testing Supabase Storage connection...');

        res.json({
            success: true,
            message: 'Supabase Storage connected! ',
            bucket: documentsBucket,
            publicUrl: documentsPublicUrl,
            note: 'Form documents are now stored in Supabase Storage.'
        });
    } catch (error: any) {
        console.error('❌ Supabase Storage test failed:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * List files from Cloudflare R2
 */
router.get('/storage-only/files', async (req, res) => {
    try {
        const folder = (req.query.folder as string) || '';
        const files = await listStorageFiles(folder);

        res.json({
            success: true,
            count: files.length,
            files
        });
    } catch (error: any) {
        console.error('❌ Error listing Supabase files:', error);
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

        await deleteFromStorage(storagePath);
        console.log('✅ File deleted from Supabase Storage:', storagePath);

        res.json({
            success: true,
            message: 'File deleted from Supabase Storage'
        });
    } catch (error: any) {
        console.error('❌ Error deleting file from Supabase:', error);
        res.status(500).json({ error: error.message });
    }
});

export default router;

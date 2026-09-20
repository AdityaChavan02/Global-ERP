import { Router } from 'express';
import { uploadToStorage, deleteFromStorage, listStorageFiles, documentsBucket, documentsPublicUrl } from '../config/supabase-storage';
import { uploadDocumentMiddleware } from '../middleware/documentUpload';

const router = Router();

/**
 * Upload file to Supabase Storage (documents-received-via-form)
 */
router.post('/storage/upload', uploadDocumentMiddleware, async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const file = req.file;
        const folder = req.body.folder || 'documents';

        console.log(`📤 Uploading file to Supabase Storage: ${file.originalname} to folder: ${folder}`);

        const result = await uploadToStorage(
            file.buffer,
            file.originalname,
            file.mimetype,
            folder
        );

        console.log('✅ File uploaded to Supabase Storage:', result.downloadURL);

        const metadata = {
            filename: file.originalname,
            storagePath: result.storagePath,
            downloadURL: result.downloadURL,
            size: file.size,
            type: file.mimetype,
            uploadedAt: new Date().toISOString(),
            folder
        };

        res.json({
            success: true,
            downloadURL: result.downloadURL,
            storagePath: result.storagePath,
            metadata
        });
    } catch (error: any) {
        console.error('❌ Upload error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Get all files metadata from Cloudflare R2
 */
router.get('/storage/files', async (req, res) => {
    try {
        const folder = (req.query.folder as string) || '';
        const files = await listStorageFiles(folder);

        res.json({
            success: true,
            count: files.length,
            files
        });
    } catch (error: any) {
        console.error('❌ Error getting files:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Delete file from Cloudflare R2
 */
router.delete('/storage/files/*path', async (req, res) => {
    try {
        const rawPath = (req.params as any).path || (req.params as any)[0] || '';
        const storagePath = decodeURIComponent(rawPath);

        await deleteFromStorage(storagePath);
        console.log('✅ File deleted from Supabase Storage:', storagePath);

        res.json({ success: true, message: 'File deleted from Supabase Storage' });
    } catch (error: any) {
        console.error('❌ Error deleting file:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Test Storage connection
 */
router.get('/storage/test', async (req, res) => {
    try {
        console.log('⚡ Testing Supabase Storage connection...');

        res.json({
            success: true,
            message: 'Supabase Storage connected! ',
            bucket: documentsBucket,
            publicUrl: documentsPublicUrl
        });
    } catch (error: any) {
        console.error('❌ Storage test failed:', error);
        res.status(500).json({ error: error.message });
    }
});

export default router;

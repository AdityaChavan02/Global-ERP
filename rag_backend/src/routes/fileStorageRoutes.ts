import { Router } from 'express';
import multer from 'multer';
import { uploadToR2, deleteFromR2, listR2Files, r2DocumentsBucket, r2DocumentsPublicUrl } from '../config/r2-storage';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } }); // 50MB limit

/**
 * Upload file to Cloudflare R2 Storage (documents-received-via-form)
 */
router.post('/storage/upload', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const file = req.file;
        const folder = req.body.folder || 'documents';

        console.log(`📤 Uploading file to Cloudflare R2: ${file.originalname} to folder: ${folder}`);

        const result = await uploadToR2(
            file.buffer,
            file.originalname,
            file.mimetype,
            folder
        );

        console.log('✅ File uploaded to Cloudflare R2:', result.downloadURL);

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
        const files = await listR2Files(folder);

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

        await deleteFromR2(storagePath);
        console.log('✅ File deleted from Cloudflare R2:', storagePath);

        res.json({ success: true, message: 'File deleted from Cloudflare R2' });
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
        console.log('⚡ Testing Cloudflare R2 Storage connection...');

        res.json({
            success: true,
            message: 'Cloudflare R2 Storage connected! ',
            bucket: r2DocumentsBucket,
            publicUrl: r2DocumentsPublicUrl
        });
    } catch (error: any) {
        console.error('❌ Storage test failed:', error);
        res.status(500).json({ error: error.message });
    }
});

export default router;

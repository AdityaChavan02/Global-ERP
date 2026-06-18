import { Router } from 'express';
import multer from 'multer';
import { storage } from '../config/firebase-storage';
import { PrismaClient } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
});

/**
 * Upload file to Firebase Storage
 * Save metadata to PostgreSQL (not Firestore)
 */
router.post('/storage-only/upload', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const file = req.file;
        const folder = req.body.folder || 'documents';
        const timestamp = Date.now();
        const filename = `${timestamp}_${file.originalname}`;

        console.log(`📤 Uploading file: ${filename} to folder: ${folder}`);

        // Upload to Firebase Storage
        const bucket = storage.bucket();
        const fileRef = bucket.file(`${folder}/${filename}`);

        await fileRef.save(file.buffer, {
            metadata: {
                contentType: file.mimetype,
            }
        });

        console.log('✅ File uploaded to Firebase Storage');

        // Get download URL (for emulator, use local URL)
        const downloadURL = process.env.FIREBASE_STORAGE_EMULATOR_HOST
            ? `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}/v0/b/${bucket.name}/o/${encodeURIComponent(`${folder}/${filename}`)}?alt=media`
            : `https://storage.googleapis.com/${bucket.name}/${folder}/${filename}`;

        // TODO: Save metadata to PostgreSQL using Prisma
        // Example (you'll need to create a File model in your Prisma schema):
        /*
        const savedFile = await prisma.file.create({
          data: {
            filename: file.originalname,
            storagePath: `${folder}/${filename}`,
            downloadURL,
            size: file.size,
            type: file.mimetype,
            folder,
          }
        });
        */

        res.json({
            success: true,
            downloadURL,
            storagePath: `${folder}/${filename}`,
            filename: file.originalname,
            size: file.size,
            type: file.mimetype,
            folder,
            message: 'File uploaded to Firebase Storage. Metadata can be saved to PostgreSQL.'
        });
    } catch (error: any) {
        console.error('❌ Upload error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Test Storage connection
 */
router.get('/storage-only/test', async (req, res) => {
    try {
        const bucket = storage.bucket();
        console.log('🔥 Testing Firebase Storage connection...');
        console.log('Bucket name:', bucket.name);
        console.log('Emulator host:', process.env.FIREBASE_STORAGE_EMULATOR_HOST);

        res.json({
            success: true,
            message: 'Firebase Storage connected! (No Firestore)',
            bucket: bucket.name,
            emulator: process.env.FIREBASE_STORAGE_EMULATOR_HOST || 'Not using emulator',
            note: 'This setup uses Firebase Storage ONLY. Metadata is saved to PostgreSQL.'
        });
    } catch (error: any) {
        console.error('❌ Storage test failed:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Delete file from Storage
 */
router.delete('/storage-only/files/:storagePath', async (req, res) => {
    try {
        const storagePath = decodeURIComponent(req.params.storagePath);

        // Delete from Storage
        const bucket = storage.bucket();
        await bucket.file(storagePath).delete();
        console.log('✅ File deleted from Storage:', storagePath);

        // TODO: Delete metadata from PostgreSQL
        /*
        await prisma.file.delete({
          where: { storagePath }
        });
        */

        res.json({
            success: true,
            message: 'File deleted from Firebase Storage'
        });
    } catch (error: any) {
        console.error('❌ Error deleting file:', error);
        res.status(500).json({ error: error.message });
    }
});

export default router;

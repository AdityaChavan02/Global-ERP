import { Router } from 'express';
import multer from 'multer';
import { storage, db } from '../config/firebase-admin';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } }); // 50MB limit

/**
 * Upload file to Firebase Storage
 */
router.post('/storage/upload', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const file = req.file;
        const folder = req.body.folder || 'documents';
        const timestamp = Date.now();
        const filename = `${timestamp}_${file.originalname}`;

        console.log(`📤 Uploading file: ${filename} to folder: ${folder}`);

        // Upload to Storage
        const bucket = storage.bucket();
        const fileRef = bucket.file(`${folder}/${filename}`);

        await fileRef.save(file.buffer, {
            metadata: {
                contentType: file.mimetype,
            }
        });

        console.log('✅ File uploaded to Storage');

        // Get download URL (for emulator, use local URL)
        const downloadURL = process.env.FIREBASE_STORAGE_EMULATOR_HOST
            ? `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}/v0/b/${bucket.name}/o/${encodeURIComponent(`${folder}/${filename}`)}?alt=media`
            : `https://storage.googleapis.com/${bucket.name}/${folder}/${filename}`;

        // Save metadata to Firestore
        const metadata = {
            filename: file.originalname,
            storagePath: `${folder}/${filename}`,
            downloadURL,
            size: file.size,
            type: file.mimetype,
            uploadedAt: new Date().toISOString(),
            folder
        };

        const docRef = await db.collection('files').add(metadata);
        console.log('✅ Metadata saved to Firestore:', docRef.id);

        res.json({
            success: true,
            downloadURL,
            docId: docRef.id,
            metadata
        });
    } catch (error: any) {
        console.error('❌ Upload error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Get all files metadata
 */
router.get('/storage/files', async (req, res) => {
    try {
        const snapshot = await db.collection('files')
            .where('deleted', '!=', true)
            .get();

        const files = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));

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
 * Get file by ID
 */
router.get('/storage/files/:docId', async (req, res) => {
    try {
        const doc = await db.collection('files').doc(req.params.docId).get();

        if (!doc.exists) {
            return res.status(404).json({ error: 'File not found' });
        }

        res.json({
            success: true,
            file: {
                id: doc.id,
                ...doc.data()
            }
        });
    } catch (error: any) {
        console.error('❌ Error getting file:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Delete file
 */
router.delete('/storage/files/:docId', async (req, res) => {
    try {
        const doc = await db.collection('files').doc(req.params.docId).get();

        if (!doc.exists) {
            return res.status(404).json({ error: 'File not found' });
        }

        const data = doc.data();
        const storagePath = data?.storagePath;

        // Delete from Storage
        if (storagePath) {
            try {
                const bucket = storage.bucket();
                await bucket.file(storagePath).delete();
                console.log('✅ File deleted from Storage:', storagePath);
            } catch (error) {
                console.warn('⚠️ Could not delete from Storage:', error);
            }
        }

        // Mark as deleted in Firestore
        await doc.ref.update({
            deleted: true,
            deletedAt: new Date().toISOString()
        });

        res.json({ success: true, message: 'File deleted' });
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
        const bucket = storage.bucket();
        console.log('🔥 Testing Firebase Storage connection...');
        console.log('Bucket name:', bucket.name);
        console.log('Emulator host:', process.env.FIREBASE_STORAGE_EMULATOR_HOST);

        res.json({
            success: true,
            message: 'Firebase Storage connected!',
            bucket: bucket.name,
            emulator: process.env.FIREBASE_STORAGE_EMULATOR_HOST || 'Not using emulator'
        });
    } catch (error: any) {
        console.error('❌ Storage test failed:', error);
        res.status(500).json({ error: error.message });
    }
});

export default router;

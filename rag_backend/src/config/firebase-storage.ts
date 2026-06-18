import { initializeApp, getApps } from 'firebase-admin/app';
import { getStorage } from 'firebase-admin/storage';

// Initialize Firebase Admin for Storage ONLY (no Firestore)
if (!getApps().length) {
    initializeApp({
        projectId: 'globalerptest-storage',
        storageBucket: 'example-bucket.invalid'
    });
}

const storage = getStorage();

// Connect to Storage emulator in development
if (process.env.NODE_ENV === 'development' || !process.env.FIREBASE_SERVICE_ACCOUNT) {
    process.env.FIREBASE_STORAGE_EMULATOR_HOST = 'localhost:9199';
    console.log('🔥 Firebase Storage connected to Emulator at localhost:9199');
}

export { storage };

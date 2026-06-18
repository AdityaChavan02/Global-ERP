import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

// Initialize Firebase Admin (for emulator, no credentials needed)
if (!getApps().length) {
    initializeApp({
        projectId: 'globalerptest-storage',
        storageBucket: 'example-bucket.invalid'
    });
}

const db = getFirestore();
const storage = getStorage();

// Connect to emulator in development
if (process.env.NODE_ENV === 'development' || !process.env.FIREBASE_SERVICE_ACCOUNT) {
    db.settings({
        host: 'localhost:8080',
        ssl: false
    });

    // Storage emulator configuration
    process.env.FIREBASE_STORAGE_EMULATOR_HOST = 'localhost:9199';

    console.log('🔥 Firebase Admin connected to Emulators (Firestore + Storage)');
}

export { db, storage };

import { initializeApp } from 'firebase/app';
import { getStorage, connectStorageEmulator } from 'firebase/storage';

const firebaseConfig = {
    apiKey: "demo-key",
    authDomain: "globalerptest-storage.firebaseapp.com",
    projectId: "globalerptest-storage",
    storageBucket: "example-bucket.invalid",
    messagingSenderId: "123456789",
    appId: "1:123456789:web:abcdef123456"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const storage = getStorage(app);

// Connect to Storage emulator in development
if (import.meta.env.DEV) {
    try {
        connectStorageEmulator(storage, 'localhost', 9199);
        console.log('🔥 Connected to Firebase Storage Emulator at localhost:9199');
    } catch (error) {
        console.warn('Storage emulator already connected or unavailable:', error);
    }
}

export { storage, app };

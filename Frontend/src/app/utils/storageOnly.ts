import { storage } from '@/config/firebase';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';

/**
 * Upload a file to Firebase Storage ONLY
 * No Firestore - metadata handled by your backend/PostgreSQL
 */
export const uploadToStorage = async (
    file: File,
    folder: string = 'documents',
    onProgress?: (progress: number) => void
): Promise<{ downloadURL: string; storagePath: string; filename: string }> => {
    try {
        // Create unique filename
        const timestamp = Date.now();
        const filename = `${timestamp}_${file.name}`;
        const storagePath = `${folder}/${filename}`;
        const storageRef = ref(storage, storagePath);

        // Start upload with progress tracking
        const uploadTask = uploadBytesResumable(storageRef, file);

        return new Promise((resolve, reject) => {
            uploadTask.on(
                'state_changed',
                (snapshot) => {
                    // Track upload progress
                    const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                    console.log(`Upload is ${progress.toFixed(2)}% done`);
                    if (onProgress) onProgress(progress);
                },
                (error) => {
                    console.error('Upload error:', error);
                    reject(error);
                },
                async () => {
                    // Upload completed successfully
                    const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);

                    console.log('✅ File uploaded to Storage:', downloadURL);
                    resolve({
                        downloadURL,
                        storagePath,
                        filename: file.name
                    });
                }
            );
        });
    } catch (error) {
        console.error('❌ Upload failed:', error);
        throw error;
    }
};

/**
 * Upload PDF to Storage
 */
export const uploadPDFToStorage = async (
    file: File,
    onProgress?: (progress: number) => void
) => {
    if (file.type !== 'application/pdf') {
        throw new Error('File must be a PDF');
    }
    return uploadToStorage(file, 'pdfs', onProgress);
};

/**
 * Upload Image to Storage
 */
export const uploadImageToStorage = async (
    file: File,
    onProgress?: (progress: number) => void
) => {
    if (!file.type.startsWith('image/')) {
        throw new Error('File must be an image');
    }
    return uploadToStorage(file, 'images', onProgress);
};

/**
 * Delete file from Storage
 */
export const deleteFromStorage = async (storagePath: string) => {
    try {
        const storageRef = ref(storage, storagePath);
        await deleteObject(storageRef);
        console.log('✅ File deleted from Storage:', storagePath);
    } catch (error) {
        console.error('❌ Delete failed:', error);
        throw error;
    }
};

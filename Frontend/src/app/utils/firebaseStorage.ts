import { storage } from '../../config/firebase';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { compressFile } from './zstdHelper';

/**
 * Upload a file (PDF, image, etc.) to Firebase Storage
 */
export const uploadFileToFirebase = async (
    file: File,
    folder: string = 'documents',
    onProgress?: (progress: number) => void
): Promise<{ downloadURL: string; storagePath: string; docId?: string; metadata?: any }> => {
    try {
        // Compress the file using Zstd before uploading
        const compressedFile = await compressFile(file);

        // Create unique filename
        const timestamp = Date.now();
        const filename = `${timestamp}_${file.name}`;
        const storagePath = `${folder}/${filename}`;
        const storageRef = ref(storage, storagePath);

        // Start upload with progress tracking
        const uploadTask = uploadBytesResumable(storageRef, compressedFile);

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

                    console.log('✅ File uploaded:', downloadURL);
                    resolve({
                        downloadURL,
                        storagePath,
                        metadata: {
                            name: file.name,
                            filename: file.name,
                            downloadURL,
                            storagePath,
                            size: file.size,
                            type: file.type,
                            uploadedAt: new Date().toISOString(),
                        },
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
 * Upload PDF specifically
 */
export const uploadPDF = async (
    file: File,
    onProgress?: (progress: number) => void
) => {
    if (file.type !== 'application/pdf') {
        throw new Error('File must be a PDF');
    }
    return uploadFileToFirebase(file, 'pdfs', onProgress);
};

/**
 * Upload Image specifically
 */
export const uploadImage = async (
    file: File,
    onProgress?: (progress: number) => void
) => {
    if (!file.type.startsWith('image/')) {
        throw new Error('File must be an image');
    }
    return uploadFileToFirebase(file, 'images', onProgress);
};

/**
 * Delete a file from Storage
 */
export const deleteFile = async (storagePath: string) => {
    try {
        // Delete from Storage
        const storageRef = ref(storage, storagePath);
        await deleteObject(storageRef);

        console.log('✅ File deleted:', storagePath);
    } catch (error) {
        console.error('❌ Delete failed:', error);
        throw error;
    }
};

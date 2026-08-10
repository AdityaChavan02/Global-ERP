import { compressFile } from './zstdHelper';

/**
 * Upload a file (PDF, image, etc.) to Cloudflare R2 Storage
 */
export const uploadFileToR2 = async (
    file: File,
    folder: string = 'documents',
    onProgress?: (progress: number) => void
): Promise<{ downloadURL: string; storagePath: string; docId?: string; metadata?: any }> => {
    try {
        if (onProgress) onProgress(10);
        const fileToUpload = await compressFile(file).catch(() => file);

        if (onProgress) onProgress(30);

        const formData = new FormData();
        formData.append('file', fileToUpload);
        formData.append('folder', folder);

        const response = await fetch('/api/storage/upload', {
            method: 'POST',
            body: formData,
        });

        if (onProgress) onProgress(90);

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.error || `Upload failed with status ${response.status}`);
        }

        const data = await response.json();

        if (onProgress) onProgress(100);

        console.log('✅ File uploaded to Cloudflare R2:', data.downloadURL);

        return {
            downloadURL: data.downloadURL,
            storagePath: data.storagePath,
            metadata: {
                name: fileToUpload.name,
                filename: file.name,
                downloadURL: data.downloadURL,
                storagePath: data.storagePath,
                size: file.size,
                type: fileToUpload.type,
                uploadedAt: new Date().toISOString(),
            },
        };
    } catch (error) {
        console.error('❌ Cloudflare R2 Upload failed:', error);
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
    return uploadFileToR2(file, 'pdfs', onProgress);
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
    return uploadFileToR2(file, 'images', onProgress);
};

/**
 * Delete a file from Cloudflare R2 Storage
 */
export const deleteFile = async (storagePath: string) => {
    try {
        const response = await fetch(`/api/storage/files/${encodeURIComponent(storagePath)}`, {
            method: 'DELETE',
        });

        if (!response.ok) {
            throw new Error('Failed to delete file');
        }

        console.log('✅ File deleted from Cloudflare R2:', storagePath);
    } catch (error) {
        console.error('❌ Delete failed:', error);
        throw error;
    }
};

/**
 * Get all files from Cloudflare R2 Storage
 */
export const getAllFiles = async (folder: string = '') => {
    try {
        const response = await fetch(`/api/storage/files?folder=${encodeURIComponent(folder)}`);
        if (!response.ok) {
            throw new Error('Failed to fetch files');
        }
        const data = await response.json();
        return data.files || [];
    } catch (error) {
        console.error('❌ Get all files failed:', error);
        throw error;
    }
};

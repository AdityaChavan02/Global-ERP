/**
 * Upload a file to Cloudflare R2 via Backend API
 * Uses Cloudflare R2 Storage exclusively
 */
export const uploadToStorage = async (
    file: File,
    folder: string = 'documents',
    onProgress?: (progress: number) => void
): Promise<{ downloadURL: string; storagePath: string; filename: string }> => {
    try {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('folder', folder);

        // Track initial upload start
        if (onProgress) onProgress(10);

        const response = await fetch('/api/storage-only/upload', {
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
            filename: data.filename || file.name,
        };
    } catch (error) {
        console.error('❌ Cloudflare R2 Upload failed:', error);
        throw error;
    }
};

/**
 * Upload PDF to Cloudflare R2 Storage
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
 * Upload Image to Cloudflare R2 Storage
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
 * Delete file from Cloudflare R2 Storage
 */
export const deleteFromStorage = async (storagePath: string) => {
    try {
        const response = await fetch(`/api/storage-only/files/${encodeURIComponent(storagePath)}`, {
            method: 'DELETE',
        });

        if (!response.ok) {
            throw new Error('Failed to delete file from R2');
        }

        console.log('✅ File deleted from R2 Storage:', storagePath);
    } catch (error) {
        console.error('❌ Delete failed:', error);
        throw error;
    }
};

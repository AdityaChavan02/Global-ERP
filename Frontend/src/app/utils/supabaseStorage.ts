/**
 * supabaseStorage.ts
 *
 * Unified file-upload utility for Supabase Storage.
 * All department form document uploads (Employee Onboarding, EPISC,
 * Vendor Onboarding, Export, Procurement, HRMS) go through this module.
 *
 * Files are sent as raw FormData to the backend which stores them
 * in the Supabase Storage bucket "documents-received-via-form".
 */

// ── Upload ───────────────────────────────────────────────────────────────────

/**
 * Upload a file to Supabase Storage via the backend API.
 */
export const uploadFile = async (
    file: File,
    folder: string = 'documents',
    onProgress?: (progress: number) => void
): Promise<{ downloadURL: string; storagePath: string; metadata?: any }> => {
    try {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('folder', folder);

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

        console.log('✅ File uploaded to Supabase Storage:', data.downloadURL);

        return {
            downloadURL: data.downloadURL,
            storagePath: data.storagePath,
            metadata: {
                name: file.name,
                filename: file.name,
                downloadURL: data.downloadURL,
                storagePath: data.storagePath,
                size: file.size,
                type: file.type,
                uploadedAt: new Date().toISOString(),
            },
        };
    } catch (error) {
        console.error('❌ Supabase Storage upload failed:', error);
        throw error;
    }
};

// ── Typed Upload Helpers ─────────────────────────────────────────────────────

/**
 * Upload a PDF document to Supabase Storage.
 */
export const uploadPDF = async (
    file: File,
    folderOrProgress?: string | ((progress: number) => void),
    onProgress?: (progress: number) => void
) => {
    if (file.type !== 'application/pdf') {
        throw new Error('File needs to be a PDF.');
    }
    const folder = typeof folderOrProgress === 'string' ? folderOrProgress : 'pdfs';
    const progressCb = typeof folderOrProgress === 'function' ? folderOrProgress : onProgress;
    return uploadFile(file, folder, progressCb);
};

/**
 * Upload an image to Supabase Storage.
 */
export const uploadImage = async (
    file: File,
    folderOrProgress?: string | ((progress: number) => void),
    onProgress?: (progress: number) => void
) => {
    if (!file.type.startsWith('image/')) {
        throw new Error('File needs to be an image.');
    }
    const folder = typeof folderOrProgress === 'string' ? folderOrProgress : 'images';
    const progressCb = typeof folderOrProgress === 'function' ? folderOrProgress : onProgress;
    return uploadFile(file, folder, progressCb);
};

// ── Delete ───────────────────────────────────────────────────────────────────

/**
 * Delete a file from Supabase Storage by its storage path.
 */
export const deleteFile = async (storagePath: string) => {
    try {
        const response = await fetch(`/api/storage-only/files/${encodeURIComponent(storagePath)}`, {
            method: 'DELETE',
        });

        if (!response.ok) {
            throw new Error('Failed to delete file from Supabase Storage');
        }

        console.log('✅ File deleted from Supabase Storage:', storagePath);
    } catch (error) {
        console.error('❌ Delete failed:', error);
        throw error;
    }
};

// ── List ─────────────────────────────────────────────────────────────────────

/**
 * List all files in a folder from Supabase Storage.
 */
export const listFiles = async (folder: string = '') => {
    try {
        const response = await fetch(`/api/storage-only/files?folder=${encodeURIComponent(folder)}`);
        if (!response.ok) {
            throw new Error('Failed to fetch files from Supabase Storage');
        }
        const data = await response.json();
        return data.files || [];
    } catch (error) {
        console.error('❌ List files failed:', error);
        throw error;
    }
};

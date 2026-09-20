import { compress, decompress } from 'zstdify';

export const compressFile = async (file: File): Promise<File> => {
    const arrayBuffer = await file.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);
    
    // Compress the data using zstdify (returns Promise)
    const compressedData = await compress(uint8Array);
    
    // Create a new File from the compressed data
    const newName = `${file.name}.zst`;
    
    return new File([compressedData.buffer as ArrayBuffer], newName, {
        type: 'application/zstd',
        lastModified: Date.now(),
    });
};

export const fetchAndDecompressZstd = async (url: string, originalMimeType: string): Promise<string> => {
    try {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Failed to fetch file: ${response.statusText}`);
        }
        
        const arrayBuffer = await response.arrayBuffer();
        const uint8Array = new Uint8Array(arrayBuffer);
        
        // Decompress the data using zstdify (returns Promise)
        const decompressedData = await decompress(uint8Array);
        
        // Create Blob and Object URL
        const blob = new Blob([decompressedData.buffer as ArrayBuffer], { type: originalMimeType });
        return URL.createObjectURL(blob);
    } catch (error) {
        console.error("Error during zstd decompression:", error);
        throw error;
    }
};

export const getMimeTypeFromOriginalName = (filename: string): string => {
    const originalName = filename.endsWith('.zst') ? filename.slice(0, -4) : filename;
    const ext = originalName.split('.').pop()?.toLowerCase();
    
    switch (ext) {
        case 'pdf': return 'application/pdf';
        case 'png': return 'image/png';
        case 'jpg':
        case 'jpeg': return 'image/jpeg';
        case 'gif': return 'image/gif';
        case 'doc': return 'application/msword';
        case 'docx': return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        case 'xls': return 'application/vnd.ms-excel';
        case 'xlsx': return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        case 'csv': return 'text/csv';
        case 'txt': return 'text/plain';
        default: return 'application/octet-stream';
    }
};

import { init, compress, decompress } from '@bokuweb/zstd-wasm';

let isInitialized = false;

const ensureInit = async () => {
    if (!isInitialized) {
        // init() fetches and instantiates the WASM module
        // We pass the URL pointing to the static public folder
        await init('/zstd.wasm');
        isInitialized = true;
    }
};

export const compressFile = async (file: File): Promise<File> => {
    await ensureInit();
    const arrayBuffer = await file.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);
    
    // Compress the data (level 10 for good compression, default is 3)
    const compressedData = compress(uint8Array, 10);
    
    // Create a new File from the compressed data
    const newName = `${file.name}.zst`;
    
    return new File([compressedData], newName, {
        type: 'application/zstd',
        lastModified: Date.now(),
    });
};

export const fetchAndDecompressZstd = async (url: string, originalMimeType: string): Promise<string> => {
    await ensureInit();
    try {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Failed to fetch file: ${response.statusText}`);
        }
        
        const arrayBuffer = await response.arrayBuffer();
        const uint8Array = new Uint8Array(arrayBuffer);
        
        // Decompress the data
        const decompressedData = decompress(uint8Array);
        
        // Create Blob and Object URL
        const blob = new Blob([decompressedData], { type: originalMimeType });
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

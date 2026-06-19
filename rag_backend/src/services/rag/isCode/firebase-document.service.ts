import { storage } from '../../../config/firebase-storage';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export class FirebaseDocumentService {
  /**
   * Downloads a document from Firebase Storage Emulator to a temporary local file.
   * @param storagePath e.g., 'candidate-documents/Design/IS-CODE-2026.pdf'
   * @returns The absolute path to the downloaded local file
   */
  async downloadDocument(storagePath: string): Promise<string> {
    try {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-ingest-'));
      const fileName = path.basename(storagePath);
      
      // If path is a full gs:// URL, extract just the file path
      let filePath = storagePath;
      if (filePath.startsWith('gs://')) {
        const parts = filePath.split('/');
        // gs://bucket_name/folder/file.pdf -> parts are ['gs:', '', 'bucket_name', 'folder', 'file.pdf']
        filePath = parts.slice(3).join('/');
      }

      const tempFilePath = path.join(tempDir, fileName);
      console.log(`[FirebaseDocumentService] Downloading ${storagePath} (as ${filePath}) to ${tempFilePath}...`);

      await storage.bucket().file(filePath).download({ destination: tempFilePath });
      
      console.log(`[FirebaseDocumentService] Successfully downloaded to ${tempFilePath}`);
      return tempFilePath;
    } catch (error) {
      console.error(`[FirebaseDocumentService] Failed to download document ${storagePath}:`, error);
      throw error;
    }
  }
}

export const firebaseDocumentService = new FirebaseDocumentService();


import { downloadFromStorage as downloadFromR2, listStorageFiles as listR2Files } from '../../../config/supabase-storage';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export class R2DocumentService {
  async downloadDocument(storagePath: string): Promise<string> {
    try {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rag-ingest-'));
      const fileName = path.basename(storagePath);
      let cleanPath = storagePath.replace(/^r2:\/\//, '').replace(/^\/+/, '');

      const tempFilePath = path.join(tempDir, fileName);
      console.log(`[R2DocumentService] Downloading path: ${cleanPath}`);

      await downloadFromR2(cleanPath, tempFilePath);

      console.log(`[R2DocumentService] Successfully downloaded to ${tempFilePath}`);
      return tempFilePath;
    } catch (error) {
      console.error(`[R2DocumentService] Failed to download document ${storagePath}:`, error);
      throw error;
    }
  }

  async listFilesInFolder(folderPath: string): Promise<string[]> {
    try {
      let cleanPath = folderPath.replace(/^r2:\/\//, '').replace(/^\/+/, '');
      const files = await listR2Files(cleanPath);
      const SUPPORTED_EXTENSIONS = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.txt', '.csv'];
      return files.filter(f => SUPPORTED_EXTENSIONS.some(ext => f.key.toLowerCase().endsWith(ext))).map(f => f.key);
    } catch (error) {
      console.error(`[R2DocumentService] Error listing files:`, error);
      return [];
    }
  }
}

export const r2DocumentService = new R2DocumentService();

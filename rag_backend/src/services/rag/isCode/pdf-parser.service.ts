import { spawn } from 'child_process';
import * as path from 'path';

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface ExtractedTable {
  pageNumber: number;
  tableNumber: number;
  markdown: string;
}

export interface ExtractedImage {
  pageNumber: number;
  imagePath: string;
}

export interface PDFExtractionResult {
  pages: ExtractedPage[];
  tables: ExtractedTable[];
  images: ExtractedImage[];
}

export class PDFParserService {
  /**
   * Spawns a Python process to extract text, tables, and images from the PDF using PyMuPDF.
   * @param localFilePath Absolute path to the PDF file
   * @returns Extracted data
   */
  async parsePDF(localFilePath: string): Promise<PDFExtractionResult> {
    return new Promise((resolve, reject) => {
      const pythonScript = path.join(__dirname, 'extract_isCode.py');
      const pythonExecutable = process.platform === 'win32' ? 'python' : 'python3';
      const processHandle = spawn(pythonExecutable, [pythonScript, localFilePath]);

      let stdoutData = '';
      let stderrData = '';

      processHandle.stdout.on('data', (data) => {
        stdoutData += data.toString();
      });

      processHandle.stderr.on('data', (data) => {
        stderrData += data.toString();
      });

      processHandle.on('close', (code) => {
        if (code !== 0) {
          console.error(`[PDFParserService] Python script exited with code ${code}: ${stderrData}`);
          return reject(new Error(`PDF extraction failed: ${stderrData}`));
        }

        try {
          // Sometimes Python libraries print warnings to stdout (e.g. "Consider using...")
          // We must isolate the JSON payload which starts with '{'
          const jsonStartIndex = stdoutData.indexOf('{');
          if (jsonStartIndex === -1) {
            throw new Error("No JSON object found in Python stdout. Output was: " + stdoutData.substring(0, 100));
          }
          const cleanStdout = stdoutData.substring(jsonStartIndex);
          const result: PDFExtractionResult = JSON.parse(cleanStdout);
          
          if ((result as any).error) {
            return reject(new Error((result as any).error));
          }
          resolve(result);
        } catch (err) {
          console.error('[PDFParserService] Failed to parse JSON from python stdout:', err);
          console.error('[PDFParserService] stdoutData length:', stdoutData.length);
          reject(err);
        }
      });
    });
  }
}

export const pdfParserService = new PDFParserService();


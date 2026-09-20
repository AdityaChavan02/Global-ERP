import { createWorker } from 'tesseract.js';
import * as fs from 'fs';
import * as path from 'path';

export interface ImageClassificationResult {
  isPureImage: boolean;
  ocrText?: string;
  wordCount: number;
}

export class OCRFilteringService {
  private worker: any = null;

  private async getWorker() {
    if (!this.worker) {
      this.worker = await createWorker('eng');
    }
    return this.worker;
  }

  /**
   * Evaluates an image crop:
   * If it contains significant text (scanned text block / header stamp), extracts text via OCR and returns isPureImage = false.
   * If it is a technical diagram, schematic, chart, or drawing, returns isPureImage = true to save in Cloudflare R2.
   */
  async classifyAndExtract(imagePath: string): Promise<ImageClassificationResult> {
    try {
      if (!fs.existsSync(imagePath)) {
        return { isPureImage: true, wordCount: 0 };
      }

      const worker = await this.getWorker();
      const ret = await worker.recognize(imagePath);
      const text = ret.data.text ? ret.data.text.trim() : '';

      // Count clean alphanumeric words
      const words = text.split(/\s+/).filter((w: string) => w.length > 2 && /[a-zA-Z0-9]/.test(w));
      const wordCount = words.length;

      // Threshold: If image has >= 10 words, it is a scanned text block or header stamp
      if (wordCount >= 10) {
        return {
          isPureImage: false,
          ocrText: text,
          wordCount
        };
      }

      // Otherwise it is a pure technical diagram/drawing
      return {
        isPureImage: true,
        ocrText: text,
        wordCount
      };
    } catch (err: any) {
      console.warn(`[OCRFilteringService] OCR check failed for ${path.basename(imagePath)}: ${err?.message}`);
      return { isPureImage: true, wordCount: 0 };
    }
  }

  async terminate() {
    if (this.worker) {
      try {
        await this.worker.terminate();
      } catch (e) {}
      this.worker = null;
    }
  }
}

export const ocrFilteringService = new OCRFilteringService();

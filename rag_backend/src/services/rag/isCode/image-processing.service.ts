import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';

import { assertExternalAiAllowed } from "../../../config/externalAi";
export class ImageProcessingService {
  private apiKey: string;
  private baseURL = 'https://openrouter.ai/api/v1/chat/completions';
  
  // Use a vision-capable model
  private model = process.env.OPENROUTER_VISION_MODEL || 'openai/gpt-4o-mini';

  constructor() {
    this.apiKey = process.env.OPENROUTER_API_KEY || 'YOUR_OPENROUTER_API_KEY';
  }

  /**
   * Reads an image file and gets a detailed description using OpenRouter Vision.
   * Includes automatic retry on network errors (e.g. ECONNRESET).
   */
  async generateDescription(imagePath: string, retries = 2): Promise<string> {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const ext = path.extname(imagePath).replace('.', '');
        const mimeType = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/png';
        
        const fileData = fs.readFileSync(imagePath);
        const base64Image = fileData.toString('base64');
        const dataUri = `data:${mimeType};base64,${base64Image}`;

        assertExternalAiAllowed("image-processing.service.ts");

        const response = await axios.post(
          this.baseURL,
          {
            model: process.env.OPENROUTER_VISION_MODEL || this.model,
            messages: [
              {
                role: 'user',
                content: [
                  {
                    type: 'text',
                    text: 'Describe this technical diagram, image, or table in detail. Focus on technical content, text, data points, and context. Be concise but thorough. Output ONLY the description without conversational filler.'
                  },
                  {
                    type: 'image_url',
                    image_url: {
                      url: dataUri
                    }
                  }
                ]
              }
            ]
          },
          {
            headers: {
              'Authorization': `Bearer ${this.apiKey}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': 'https://global-erp.app', 
              'X-Title': 'Global-ERP'
            },
            timeout: 30000
          }
        );

        const content = response.data?.choices?.[0]?.message?.content;
        if (content) {
          return content.trim();
        }
        console.warn(`[ImageProcessingService] Vision API returned empty choices for ${path.basename(imagePath)}. Using default description.`);
        return 'Diagram / schematic figure contained in the document.';
      } catch (error: any) {
        const statusCode = error?.response?.status;
        // If 4xx client error (429 Rate Limit, 402 Payment Required, 400 Bad Request), don't waste time retrying
        if (statusCode && statusCode >= 400 && statusCode < 500) {
          console.warn(`[ImageProcessingService] Vision API returned ${statusCode} (${error?.response?.data?.error?.message || error?.message}) for ${path.basename(imagePath)}. Using default description.`);
          return 'Diagram / schematic figure contained in the document.';
        }
        if (attempt < retries) {
          console.warn(`[ImageProcessingService] Retry ${attempt + 1}/${retries} for ${path.basename(imagePath)} due to network glitch: ${error?.code || error?.message}`);
          await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
          continue;
        }
        console.warn(`[ImageProcessingService] Vision call failed for ${path.basename(imagePath)} (${error?.code || error?.message}), safely using default description.`);
        return 'Diagram / schematic figure contained in the document.';
      }
    }
    return 'Diagram / schematic figure contained in the document.';
  }
}

export const imageProcessingService = new ImageProcessingService();

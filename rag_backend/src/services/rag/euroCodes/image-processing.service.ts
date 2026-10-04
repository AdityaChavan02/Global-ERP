import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';

import { assertExternalAiAllowed } from "../../../config/externalAi";
export class ImageProcessingService {
  private apiKey: string;
  private baseURL = 'https://openrouter.ai/api/v1/chat/completions';
  
  // Use a vision-capable model
  private model = process.env.OPENROUTER_VISION_MODEL || 'google/gemini-2.0-flash-001';

  constructor() {
    this.apiKey = process.env.OPENROUTER_API_KEY || 'YOUR_OPENROUTER_API_KEY';
  }

  /**
   * Reads an image file and gets a detailed description using OpenRouter Vision.
   */
  async generateDescription(imagePath: string): Promise<string> {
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
          model: this.model,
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
          }
        }
      );

      return response.data.choices[0].message.content.trim();
    } catch (error) {
      console.error(`[ImageProcessingService] Failed to process image ${imagePath}:`, error);
      return 'Image processing failed or no description available.';
    }
  }
}

export const imageProcessingService = new ImageProcessingService();

import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { HierarchyMetadata, hierarchyParserService } from './hierarchy-parser.service';
import { ExtractedPage, ExtractedTable, ExtractedImage } from './pdf-parser.service';
import { v4 as uuidv4 } from 'uuid';

export interface ChunkMetadata extends HierarchyMetadata {
  chunkId: string;
  pageNumber: number;
  contentType: 'TEXT' | 'TABLE' | 'IMAGE';
  text: string;
  cloudinary_url?: string;
}

export class ChunkingService {
  private textSplitter: RecursiveCharacterTextSplitter;

  constructor() {
    this.textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: 800, // Roughly characters/tokens, we use characters approx 4 chars = 1 token so 3200 chars. Wait, RecursiveCharacterTextSplitter uses chunk length. Let's use 3200 characters to approximate 800 tokens.
      chunkOverlap: 600, // Approx 150 tokens
      separators: ['\n\n', '\n', ' ', ''] // Prioritize paragraph splitting
    });
  }

  async createChunks(pages: ExtractedPage[], tables: ExtractedTable[], images: ExtractedImage[], imageDescriptions: Map<string, string>, imageUrls?: Map<string, string>): Promise<ChunkMetadata[]> {
    const chunks: ChunkMetadata[] = [];
    
    // Process text
    let currentHierarchy: HierarchyMetadata = { chapter: null, section: null, subsection: null };

    for (const page of pages) {
      const lines = page.text.split('\n');
      
      // We will accumulate lines to chunk them, but we want to attach the hierarchy at the time the text is processed.
      // A more accurate way: split the page text into paragraphs first.
      const paragraphs = page.text.split('\n\n').map(p => p.trim()).filter(p => p.length > 0);
      
      for (const para of paragraphs) {
        // Update hierarchy if this paragraph is a heading
        const linesInPara = para.split('\n');
        for (const line of linesInPara) {
          currentHierarchy = hierarchyParserService.updateHierarchy(line, currentHierarchy);
        }

        // Split paragraph if it's too long, but usually paragraphs are small enough.
        const paraChunks = await this.textSplitter.splitText(para);
        
        for (const pt of paraChunks) {
          chunks.push({
            chunkId: uuidv4(),
            pageNumber: page.pageNumber,
            contentType: 'TEXT',
            text: pt,
            ...currentHierarchy
          });
        }
      }
    }

    // Process tables
    for (const table of tables) {
      chunks.push({
        chunkId: uuidv4(),
        pageNumber: table.pageNumber,
        contentType: 'TABLE',
        text: table.markdown,
        chapter: null, // Depending on complexity, we could guess, but let's leave null for non-text
        section: null,
        subsection: null
      });
    }

    // Process images
    for (const img of images) {
      const desc = imageDescriptions.get(img.imagePath) || "An image without description.";
      const url = imageUrls?.get(img.imagePath) || undefined;
      chunks.push({
        chunkId: uuidv4(),
        pageNumber: img.pageNumber,
        contentType: 'IMAGE',
        text: desc,
        cloudinary_url: url,
        chapter: null,
        section: null,
        subsection: null
      });
    }

    return chunks;
  }
}

export const chunkingService = new ChunkingService();

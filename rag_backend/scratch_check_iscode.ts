process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { pdfParserService } from './src/services/rag/isCode/pdf-parser.service';
import { r2DocumentService } from './src/services/rag/isCode/r2-document.service';

async function testSingleDoc(storagePath: string) {
  console.log(`Testing document parsing for: ${storagePath}`);
  try {
    const localPath = await r2DocumentService.downloadDocument(storagePath);
    console.log(`Downloaded to: ${localPath}`);
    const res = await pdfParserService.parsePDF(localPath);
    console.log(`Success! Pages: ${res.pages.length}, Tables: ${res.tables.length}, Images: ${res.images.length}`);
  } catch (err) {
    console.error(`Error parsing ${storagePath}:`, err);
  }
}

testSingleDoc('is_code_docs/STRUCTURAL SECTIONS/1852.pdf');

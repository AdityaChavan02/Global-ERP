import * as fs from "fs";
import * as path from "path";
import { extractPdfImages } from "./src/services/rag/databaseService/pdfImageExtractor";

async function run() {
    const pdfPath = path.join(__dirname, "testing.pdf");
    if (!fs.existsSync(pdfPath)) {
        console.error("testing.pdf not found");
        return;
    }
    
    const buffer = fs.readFileSync(pdfPath);
    console.log("Extracting images from testing.pdf...");
    
    try {
        const images = await extractPdfImages(buffer, "testing.pdf", []);
        console.log(`Extracted ${images.length} images.`);
        if (images.length > 0) {
            console.log("First image URL:", images[0].cloudinaryUrl);
        }
    } catch (err) {
        console.error("Extraction error:", err);
    }
}

run();

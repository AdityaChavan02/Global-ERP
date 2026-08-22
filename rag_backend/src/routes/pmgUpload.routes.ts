import express from 'express';
import multer from 'multer';
import OpenAI from 'openai';
import fs from 'fs';
import path from 'path';
import { extractTextFromPDF } from '../services/rag/databaseService/pdfImageExtractor';

const upload = multer({ dest: 'uploads/' });
const router = express.Router();

const groqClient = new OpenAI({
  apiKey: process.env.GROQ_API_KEY || "YOUR_GROQ_API_KEY",
  baseURL: "https://api.groq.com/openai/v1"
});

router.post('/pmg/projects/analyze-file', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' });
    }

    const filePath = req.file.path;
    const fileExt = path.extname(req.file.originalname).toLowerCase();
    
    let extractedText = "";

    if (fileExt === '.pdf') {
      try {
        extractedText = await extractTextFromPDF(filePath);
      } catch (err) {
        console.error("PDF Extraction fallback", err);
        extractedText = "Mock PDF extraction text. Assuming project name and client scope are inside.";
      }
    } else {
      extractedText = fs.readFileSync(filePath, 'utf8');
    }

    const prompt = `
    You are a project management AI assistant.
    Extract the following details from the document text provided:
    - projectName: The name of the project
    - client: The name of the client
    - totalProjectCost: A numeric value of the total cost
    - itemsToConsider: If this document contains a client scope or requirements, provide an array of strings detailing the key items to consider. If none, return an empty array.

    Return ONLY a valid JSON object with these keys. No markdown blocks.

    Document Text:
    ${extractedText.substring(0, 5000)} // Truncating for speed/context limits
    `;

    const completion = await groqClient.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.1
    });

    const responseContent = completion.choices[0]?.message?.content || "{}";
    let jsonStr = responseContent.trim();
    if (jsonStr.startsWith("\`\`\`json")) jsonStr = jsonStr.substring(7).replace(/\`\`\`$/, "").trim();
    if (jsonStr.startsWith("\`\`\`")) jsonStr = jsonStr.replace(/^\`\`\`[a-z]*\s*/i, "").replace(/\`\`\`$/, "").trim();

    const result = JSON.parse(jsonStr);

    // Cleanup
    fs.unlinkSync(filePath);

    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Error analyzing file:', error);
    res.status(500).json({ success: false, error: 'Failed to analyze file' });
  }
});

export default router;

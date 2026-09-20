import * as fs from "fs";
import { generateAnswer } from "./src/services/rag/databaseService/answerGenerationService";

async function run() {
  const context = {
    formattedContext: "Kyoto is a beautiful place in Japan. It has ancient temples. \n\n--- AVAILABLE IMAGES ---\n[IMAGE_ID: doc_0]\nURL: https://res.cloudinary.com/demo/image/upload/sample.jpg\nSource: testing.pdf\nDescription: Figure 1: The beautiful temples of Kyoto\nKeywords: temples, kyoto, japan",
    sources: ["testing.pdf"],
    dbRan: false,
    extractedImages: [],
    imageCatalog: [{
      id: "doc_0",
      url: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
      source_type: "document" as const,
      source_name: "testing.pdf",
      description: "Figure 1: The beautiful temples of Kyoto",
      keywords: ["temples", "kyoto", "japan"]
    }]
  };

  const res = await generateAnswer("give me visiting place details in japan", context, []);
  console.log("=== RAW ANSWER ===");
  console.log(res.answer);
  console.log("==================");
}

run().catch(console.error);

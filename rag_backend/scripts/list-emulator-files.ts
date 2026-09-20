import { storage } from '../src/config/firebase-storage';

async function main() {
  try {
    const bucket = storage.bucket();
    const [files] = await bucket.getFiles();
    console.log("=== Files in Firebase Storage Emulator ===");
    files.forEach((f: any) => {
      console.log(`- ${f.name} (${f.metadata.size} bytes)`);
    });
  } catch (err) {
    console.error("Failed to list files:", err);
  }
}

main();

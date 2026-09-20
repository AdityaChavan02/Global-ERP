const { execFile } = require("child_process");
const fs = require("fs");
const path = require("path");
const util = require("util");
const execFileAsync = util.promisify(execFile);

async function run() {
  const samplePdfPath = path.join(__dirname, "sample_test.pdf");
  if (!fs.existsSync(samplePdfPath)) {
    console.error("sample_test.pdf not found!");
    return;
  }
  
  const scriptPath = path.join(__dirname, "src/services/rag/databaseService/extract_images_fitz.py");
  
  console.log("Running python script on sample_test.pdf...");
  try {
    const { stdout, stderr } = await execFileAsync("python", [scriptPath, samplePdfPath], { maxBuffer: 1024 * 1024 * 10 });
    console.log("STDERR:", stderr);
    
    const jsonStr = stdout.substring(stdout.indexOf("{"));
    const result = JSON.parse(jsonStr);
    console.log("Parsed result:", JSON.stringify(result, null, 2));
  } catch (err) {
    console.error("Execution failed:", err);
  }
}

run();

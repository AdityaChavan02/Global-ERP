const fs = require("fs");
const https = require("https");
const { execFile } = require("child_process");
const util = require("util");
const execFileAsync = util.promisify(execFile);
const path = require("path");

const url = "https://res.cloudinary.com/dfo52luqb/image/upload/v1780656383/rag_uploads/testing.pdf_6abab4dd-7997-493b-9f6a-8ef36eff06c4.pdf";
const dest = path.join(__dirname, "test_download.pdf");

https.get(url, (res) => {
  if (res.statusCode !== 200) {
    console.error(`Failed to download: ${res.statusCode}`);
    return;
  }
  const fileStream = fs.createWriteStream(dest);
  res.pipe(fileStream);
  fileStream.on("finish", async () => {
    fileStream.close();
    console.log("Downloaded successfully.");
    
    const scriptPath = path.join(__dirname, "src/services/rag/databaseService/extract_images_fitz.py");
    try {
      const { stdout } = await execFileAsync("python", [scriptPath, dest], { maxBuffer: 1024 * 1024 * 10 });
      const jsonStr = stdout.substring(stdout.indexOf("{"));
      console.log(JSON.stringify(JSON.parse(jsonStr), null, 2));
    } catch (err) {
      console.error(err);
    }
  });
}).on("error", (err) => {
  console.error(err.message);
});

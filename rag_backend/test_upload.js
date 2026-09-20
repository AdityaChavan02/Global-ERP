const fs = require("fs");
const path = require("path");
const FormData = require("form-data");
const axios = require("axios");

async function run() {
  const filePath = path.join(__dirname, "sample_test.pdf");
  if (!fs.existsSync(filePath)) {
    console.error("sample_test.pdf not found");
    return;
  }

  const formData = new FormData();
  formData.append("file", fs.createReadStream(filePath));
  
  try {
    const res = await axios.post("http://localhost:5000/upload", formData, {
      headers: formData.getHeaders()
    });
    console.log("Upload success:", res.data);
  } catch (err) {
    console.error("Upload failed:", err.response ? err.response.data : err.message);
  }
}

run();

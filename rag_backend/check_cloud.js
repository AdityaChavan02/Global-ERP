require("dotenv").config();
const cloudinary = require("cloudinary").v2;

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

async function run() {
  try {
    const res = await cloudinary.api.resource("rag_uploads/testing.pdf_6abab4dd-7997-493b-9f6a-8ef36eff06c4.pdf", { resource_type: "image" });
    console.log("Resource info:", res.secure_url);
  } catch (err) {
    console.error(err);
  }
}
run();

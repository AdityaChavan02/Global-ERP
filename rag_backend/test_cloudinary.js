import { v2 as cloudinary } from "cloudinary";
import * as dotenv from "dotenv";
dotenv.config();
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});
async function run() {
    console.log("Testing Cloudinary upload...");
    try {
        const res = await cloudinary.uploader.upload("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", {
            folder: "rag_images"
        });
        console.log("Success:", res.secure_url);
    }
    catch (err) {
        console.error("Cloudinary error:", err);
    }
}
run();

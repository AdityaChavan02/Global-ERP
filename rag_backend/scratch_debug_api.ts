import axios from "axios";
import OpenAI from "openai";
import "dotenv/config";

const apiKey = process.env.OPENROUTER_API_KEY;
console.log("Using API Key:", apiKey ? `${apiKey.substring(0, 15)}...` : "undefined");

async function testAxios() {
  try {
    const response = await axios.post(
      "https://openrouter.ai/api/v1/embeddings",
      {
        model: "nvidia/llama-nemotron-embed-vl-1b-v2:free",
        input: "hello world"
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        }
      }
    );
    console.log("Axios Success:", response.data);
  } catch (error: any) {
    console.error("Axios Error:", error.response?.status, error.response?.data || error.message);
  }
}

async function testOpenAI() {
  try {
    const openai = new OpenAI({
      apiKey: apiKey,
      baseURL: "https://openrouter.ai/api/v1"
    });
    const response = await openai.embeddings.create({
      model: "nvidia/llama-nemotron-embed-vl-1b-v2:free",
      input: "hello world"
    });
    console.log("OpenAI Success:", response.data);
  } catch (error: any) {
    console.error("OpenAI Error:", error.message, error);
  }
}

async function run() {
  console.log("--- Testing Axios ---");
  await testAxios();
  console.log("\n--- Testing OpenAI SDK ---");
  await testOpenAI();
}

run();

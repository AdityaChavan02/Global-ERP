import axios from 'axios';
import 'dotenv/config';

async function main() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_VISION_MODEL || 'openai/gpt-4o-mini';

  console.log(`Testing OpenRouter Vision Model: ${model}`);

  // 1x1 transparent png pixel base64
  const sampleBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  const dataUri = `data:image/png;base64,${sampleBase64}`;

  try {
    const res = await axios.post(
      'https://openrouter.ai/api/v1/chat/completions',
      {
        model: model,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Describe this image in one word.' },
              { type: 'image_url', image_url: { url: dataUri } }
            ]
          }
        ]
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      }
    );

    console.log('✅ OpenRouter Vision Response Status:', res.status);
    console.log('✅ OpenRouter Output:', res.data.choices[0].message.content);
  } catch (err: any) {
    console.error('❌ OpenRouter Error Status:', err.response?.status);
    console.error('❌ OpenRouter Error Data:', err.response?.data);
  }
}

main();

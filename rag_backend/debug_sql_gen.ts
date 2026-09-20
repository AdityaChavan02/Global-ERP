import * as dotenv from 'dotenv';
dotenv.config();
import { OpenAI } from 'openai';
import { getDepartmentSchema } from './src/services/rag/databaseService/schemaDefinitions';

const secondaryClient = new OpenAI({
  apiKey: process.env.CEREBRAS_API_KEY || 'YOUR_CEREBRAS_API_KEY',
  baseURL: 'https://api.cerebras.ai/v1'
});

async function test() {
  const schema = getDepartmentSchema('dept-export');
  const userQuery = 'Alpha Global Freight Pvt Ltd registered address';
  
  const systemPrompt = You are a PostgreSQL expert. Your ONLY task is to return a valid SQL query based on the schema and question.
Return ONLY the SQL query wrapped in \\\sql ... \\\ block.
If the query cannot be answered using the schema, return an empty string.;

  const userContent = SCHEMA:\n\n\nUSER QUERY:\n;

  const res = await secondaryClient.chat.completions.create({
    model: 'gpt-oss-120b',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent }
    ]
  });

  console.log('RAW RESPONSE:', res.choices[0].message?.content);
}
test();

import * as dotenv from 'dotenv';
dotenv.config();
import { generateSQLQuery } from './src/services/rag/databaseService/databaseQueryGenerator';

async function runTests() {
  console.log("=== Testing SQL Generation ===");
  const queries = [
    { text: "Alpha Global Freight Pvt Ltd registered address", dept: "dept-export" },
    { text: "give me details about Alpha Global Freight Pvt Ltd", dept: "dept-export" },
    { text: "what is the email of blue ocean logistics", dept: "dept-export" },
    { text: "Ifsc Code of blue ocean logistic with bank details", dept: "dept-export" },
    { text: "Horizon Customs Brokers information", dept: "dept-export" },
    { text: "give me detail of ocean gate in table format so i can export", dept: "dept-export" },
    { text: "Blue Ocean Logistics all details in table format", dept: "dept-export" }
  ];

  for (const q of queries) {
    console.log(`\nTesting query: "${q.text}" for dept: ${q.dept}`);
    const result = await generateSQLQuery(q.text, q.dept);
    console.log(`Generated SQL: ${result.sql}`);
  }
}
runTests();

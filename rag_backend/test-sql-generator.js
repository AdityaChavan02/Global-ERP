require("dotenv").config();
const { generateSQLQuery } = require('./src/services/rag/databaseService/databaseQueryGenerator');

async function run() {
  console.log("Testing EMP001:");
  let res1 = await generateSQLQuery('give details of EMP001');
  console.log("EMP001 SQL:", res1.sql);

  console.log("Testing EMP002:");
  let res2 = await generateSQLQuery('give details of EMP002');
  console.log("EMP002 SQL:", res2.sql);
}
run();

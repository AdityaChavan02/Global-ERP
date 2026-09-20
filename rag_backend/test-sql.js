require('dotenv').config({ path: './src/services/rag/rag_service/.env' });
const { generateSQLQuery } = require('./src/services/rag/databaseService/databaseQueryGenerator');
const { validateAndSanitizeSQL, executeSQL } = require('./src/services/rag/databaseService/sqlValidatorService');

async function main() {
  const query = "give me details of EMP 002";
  console.log('Query:', query);
  
  const { sql, explanation } = await generateSQLQuery(query, "admin");
  console.log('Generated SQL:', sql);
  console.log('Explanation:', explanation);
  
  if (!sql) {
    console.log('ERROR: No SQL generated!');
    process.exit(1);
  }
  
  const validation = validateAndSanitizeSQL(sql);
  console.log('Valid:', validation.isValid);
  
  if (validation.isValid) {
    const rows = await executeSQL(validation.sanitizedSql);
    console.log('Rows:', Array.isArray(rows) ? rows.length : 0);
    console.log('Data:', JSON.stringify(rows, null, 2).substring(0, 3000));
  }
}

main().catch(e => { console.error(e); process.exit(1); });

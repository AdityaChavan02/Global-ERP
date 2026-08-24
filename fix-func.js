const fs = require('fs');
const path = require('path');
const schemaPath = path.join(process.cwd(), 'rag_backend', 'src', 'services', 'rag', 'databaseService', 'databaseSchemaProvider.ts');
let content = fs.readFileSync(schemaPath, 'utf8');

const newFunc = `export function getSchemaAsPromptContext(departmentId?: string): string {
  // Let the LLM access the full schema so it can answer cross-department queries.
  // The downstream Postgres user executing the query will be constrained by Row-Level Security (RLS) if applicable.
  const filteredSchema = QUERYABLE_SCHEMA;

  return filteredSchema.map((table) => {
    const columnLines = table.columns.map((col) => {
      const notes = col.notes ? \` - \${col.notes}\` : "";
      return \`    - \${col.name} (\${col.type})\${notes}\`;
    });
    return \`## Table: "\${table.tableName}"  (Model: \${table.modelName})\\n_\${table.description}_\\n\${columnLines.join("\\n")}\`;
  }).join("\\n\\n");
}`;

content = content.replace(/export function getSchemaAsPromptContext[\s\S]*?(?=\/\*\*[\s\n]*\* Returns just the table names)/, newFunc + '\n\n');
fs.writeFileSync(schemaPath, content);
console.log("Replaced function");

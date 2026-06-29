import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const filePath = path.join(__dirname, 'src', 'services', 'procurementApi.ts');
let content = fs.readFileSync(filePath, 'utf8');

if (!content.includes('getAllVendorAuditLogs')) {
  const apiFunc = `\nexport const getAllVendorAuditLogs = async () => {\n  const res = await fetch(\`/api/procurement/audit-logs\`, {\n    headers: {\n      Authorization: \`Bearer \${localStorage.getItem('token')}\`,\n    },\n  });\n  if (!res.ok) throw new Error('Failed to fetch audit logs');\n  return res.json();\n};\n`;
  content += apiFunc;
  fs.writeFileSync(filePath, content, 'utf8');
}
console.log("Patched API");

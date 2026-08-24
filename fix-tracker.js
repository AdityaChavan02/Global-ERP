const fs = require('fs');
const path = require('path');
const file = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', 'PMGFinancialTracker.tsx');
let content = fs.readFileSync(file, 'utf8');

// Add import
if (!content.includes('RightClickFlag')) {
  content = content.replace('import { BarChart3', 'import { RightClickFlag } from "./ui/RightClickFlag";\nimport { getUser } from "../utils/auth";\nimport { BarChart3');
}

// Add user role detection
if (!content.includes('const currentUserDept')) {
  content = content.replace('export default function PMGFinancialTracker() {', `export default function PMGFinancialTracker() {\n  const user = getUser();\n  const currentUserDept = user?.department_id?.toLowerCase() || 'unknown';\n  const isPmg = currentUserDept === 'pmg';`);
}

// Wrap table cells with RightClickFlag
// The table is in PMGFinancialTracker.tsx. We need to find the <td> cells rendering the data.
content = content.replace(
  /<td className="px-3 py-3 font-medium text-gray-900 border-r border-white\/20">\{entry\.projectName\}<\/td>/g,
  '<td className="px-3 py-3 font-medium text-gray-900 border-r border-white/20"><RightClickFlag entityType="BillingEntry" entityId={entry.id} field="projectName" targetDept="finance">{entry.projectName}</RightClickFlag></td>'
);

content = content.replace(
  /<td className="px-3 py-3 border-r border-white\/20">\{entry\.location \|\| "-"\}<\/td>/g,
  '<td className="px-3 py-3 border-r border-white/20"><RightClickFlag entityType="BillingEntry" entityId={entry.id} field="location" targetDept="finance">{entry.location || "-"}</RightClickFlag></td>'
);

// Disable editing for PMG
content = content.replace(
  /<button onClick=\{\(\) => openEditEntry\(entry\)\}/g,
  '{!isPmg && <button onClick={() => openEditEntry(entry)}'
);

content = content.replace(
  /<button onClick=\{\(\) => deleteEntry\(entry\)\}/g,
  '{!isPmg && <button onClick={() => deleteEntry(entry)}'
);

content = content.replace(
  /<button\s+onClick=\{\(\) => resetDraft\(\)\}\s+className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r/g,
  '{!isPmg && <button onClick={() => resetDraft()} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r'
);

content = content.replace(
  /<span>Add Project Entry<\/span><\/button>/g,
  '<span>Add Project Entry</span></button>}'
);

content = content.replace(
  /aria-label=\{\`Edit \$\{entry.projectName\}\`\}><Pencil className="h-4 w-4" \/><\/button>/g,
  'aria-label={`Edit ${entry.projectName}`}><Pencil className="h-4 w-4" /></button>}'
);

content = content.replace(
  /aria-label=\{\`Delete \$\{entry.projectName\}\`\}><Trash2 className="h-4 w-4" \/><\/button>/g,
  'aria-label={`Delete ${entry.projectName}`}><Trash2 className="h-4 w-4" /></button>}'
);

fs.writeFileSync(file, content);
console.log('Fixed PMGFinancialTracker');

const fs = require('fs');
const path = require('path');
const file = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', 'AssetManagementForm.tsx');
let content = fs.readFileSync(file, 'utf8');

content = content.replace(
  /const res = await fetch\(\`\/api\/employee\/\$\{encodeURIComponent\(empNo\.trim\(, \{ credentials: "same-origin" \}\)\)\}\`\);/g,
  'const res = await fetch(`/api/employee/${encodeURIComponent(empNo.trim())}`, { credentials: "same-origin" });'
);

fs.writeFileSync(file, content);
console.log('Fixed AssetManagementForm correctly');

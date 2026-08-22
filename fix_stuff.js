const fs = require('fs');
const path = require('path');

const assetFile = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', 'AssetManagementForm.tsx');
let assetContent = fs.readFileSync(assetFile, 'utf8');
assetContent = assetContent.replace(
  /empNo\.trim\(, \{ credentials: "same-origin" \}\)\)/g,
  'empNo.trim())}`, { credentials: "same-origin" }'
);
fs.writeFileSync(assetFile, assetContent);
console.log('Fixed AssetManagementForm');

const flagFile = path.join(process.cwd(), 'rag_backend', 'src', 'routes', 'flag.routes.ts');
let flagContent = fs.readFileSync(flagFile, 'utf8');
flagContent = flagContent.replace(/department_id/g, 'department');
fs.writeFileSync(flagFile, flagContent);
console.log('Fixed flag routes');

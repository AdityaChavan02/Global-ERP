const fs = require('fs');
const path = require('path');
const file = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', 'ui', 'MasterDeliverablesList.tsx');
let content = fs.readFileSync(file, 'utf8');

content = content.replace(/style=\{\{ width: \\\`\\\$\{deliv\.progress\}%\\\` \}\}/g, 'style={{ width: `${deliv.progress}%` }}');
content = content.replace(/className=\{\\\`px-2\.5(.*?)\\\$\{(.*?)\}\\\`\}/g, 'className={`px-2.5$1${$2}`}');

fs.writeFileSync(file, content);
console.log('Fixed master list syntax');

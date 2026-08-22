const fs = require('fs');
const path = require('path');

function processDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      processDir(fullPath);
    } else if (fullPath.endsWith('.tsx') || fullPath.endsWith('.ts')) {
      let content = fs.readFileSync(fullPath, 'utf8');
      let originalContent = content;

      content = content.replace(/\{\s*credentials:\s*["']same-origin["']\s*,([^}]*?)credentials:\s*["']same-origin["']/g, '{$1 credentials: "same-origin"');
      
      // RightClickFlag.tsx errors:
      // src/app/components/ui/RightClickFlag.tsx(3,10): error TS2305: Module '"../../utils/auth"' has no exported member 'getUser'.
      // src/app/components/ui/RightClickFlag.tsx(18,16): error TS2304: Cannot find name 'getCurrentUser'.
      // I wrote `import { getCurrentUser } from "../../utils/auth";` but maybe it failed?
      
      if (content !== originalContent) {
        fs.writeFileSync(fullPath, content);
      }
    }
  }
}

processDir(path.join(process.cwd(), 'Frontend', 'src'));
console.log('Fixed separated duplicated properties.');

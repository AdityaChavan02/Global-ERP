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

      // Fix `credentials: "same-origin"` duplicates. Easiest way: remove ALL `credentials: "same-origin"` that are followed by `,` or line breaks, 
      // then just keep one. Instead of regex matching the gap, just string-replace if we find two inside the same block.
      // But actually, we can just replace ANY `credentials:\s*["']same-origin["']\s*,?` with nothing! Wait, no, that removes all.
      // Let's just find `credentials: "same-origin",` anywhere and if it occurs twice in the same 5 lines, delete one?
      // Better regex for duplicate in the same object block (between `{` and `}`):
      // No, let's just do a greedy match up to the next `credentials` as long as there is no `}` between them.
      content = content.replace(/credentials:\s*["']same-origin["']\s*,([^}]*?)credentials:\s*["']same-origin["']/g, '$1 credentials: "same-origin"');
      // Run it multiple times to catch 3x duplicates
      content = content.replace(/credentials:\s*["']same-origin["']\s*,([^}]*?)credentials:\s*["']same-origin["']/g, '$1 credentials: "same-origin"');
      content = content.replace(/credentials:\s*["']same-origin["']\s*,([^}]*?)credentials:\s*["']same-origin["']/g, '$1 credentials: "same-origin"');
      
      // RightClickFlag.tsx errors
      content = content.replace(/import \{ getUser \} from ['"]\.\.\/\.\.\/utils\/auth['"];/g, 'import { getCurrentUser } from "../../utils/auth";');
      content = content.replace(/import \{ getUser \} from ['"]\.\.\/utils\/auth['"];/g, 'import { getCurrentUser } from "../utils/auth";');
      content = content.replace(/const user = getUser\(\);/g, 'const user = getCurrentUser();');

      if (content !== originalContent) {
        fs.writeFileSync(fullPath, content);
      }
    }
  }
}

processDir(path.join(process.cwd(), 'Frontend', 'src'));

const pmgFile = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', 'PMGDashboard.tsx');
let pmgContent = fs.readFileSync(pmgFile, 'utf8');
// Fix TS2345: Argument of type '"master-deliverables"' is not assignable to parameter of type 'WarRoomTab'
// It means my regex didn't expand WarRoomTab properly. Let's force it.
pmgContent = pmgContent.replace(/type WarRoomTab = [^;]+;/, 'type WarRoomTab = "master-deliverables" | "overview" | "plan90" | "plan30" | "scrum" | "www" | "billing-collection" | "premortem" | "vendor-master";');
fs.writeFileSync(pmgFile, pmgContent);

console.log('Fixed everything.');

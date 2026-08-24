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

      content = content.replace(/credentials:\s*"same-origin"\s*,\s*credentials:\s*"same-origin"/g, 'credentials: "same-origin"');
      
      content = content.replace(/encodeURIComponent\(([^,]+),\s*\{\s*credentials:\s*"same-origin"\s*\}\)/g, 'encodeURIComponent($1)');
      content = content.replace(/JSON\.stringify\(([^,]+),\s*\{\s*credentials:\s*"same-origin"\s*\}\)/g, 'JSON.stringify($1)');
      
      // Some other functions might have it. Let's find all `, { credentials: "same-origin" }` and check if they are inside fetch.
      // Easiest is just to run `npm run build` again and fix the errors individually if there are few.
      // Wait, there's `DepartmentDeliverablesSchedule.tsx(123,98): error TS2554: Expected 1 arguments, but got 2.`
      // Let's replace any `(someVar, { credentials: "same-origin" })` where `someVar` is inside `setCurrentWeek` or similar? No, I'll just remove `, { credentials: "same-origin" }` if it follows a `)` that belongs to encodeURIComponent or similar... No, that's too complex.
      // Let's use `npm run build` output to fix them.
      
      if (content !== originalContent) {
        fs.writeFileSync(fullPath, content);
      }
    }
  }
}

processDir(path.join(process.cwd(), 'Frontend', 'src'));
console.log('Fixed encodeURIComponent issues.');

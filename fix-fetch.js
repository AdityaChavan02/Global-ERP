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

      // Fix `fetch(url, { credentials: "same-origin" }, { credentials: "same-origin" })`
      // Wait, TS says "Expected 1 arguments, but got 2" which means something like:
      // fetch(url, { method: "DELETE" }, { credentials: "same-origin" })
      // Let's replace `, { credentials: "same-origin" }\)` with `)` when it's passed as a third arg or whatever.
      // A better way is to just remove `, { credentials: "same-origin" }` and then add it properly.
      // But we can just fix the specific cases.
      
      // Fix duplicate object properties: `{ method: "DELETE", credentials: "same-origin", credentials: "same-origin" }`
      content = content.replace(/credentials:\s*"same-origin"\s*,\s*credentials:\s*"same-origin"/g, 'credentials: "same-origin"');
      content = content.replace(/credentials:\s*'same-origin'\s*,\s*credentials:\s*'same-origin'/g, 'credentials: "same-origin"');

      // Fix `Expected 1 arguments, but got 2`
      // This is likely `JSON.stringify(..., { credentials: "same-origin" })` or `map(..., { credentials: "same-origin" })`
      // because the previous agent probably just regex replaced `)` with `, { credentials: "same-origin" })` blindly on lines with fetch!
      // Let's look for `, { credentials: "same-origin" }` that shouldn't be there.
      // Let's just remove ALL `, { credentials: "same-origin" }` that appear right before `)` and aren't in fetch.
      // Actually, it's safer to remove `, { credentials: "same-origin" }` from lines that don't have `fetch(` just before it.
      
      if (content !== originalContent) {
        fs.writeFileSync(fullPath, content);
      }
    }
  }
}

processDir(path.join(process.cwd(), 'Frontend', 'src'));
console.log('Fixed duplicated properties.');

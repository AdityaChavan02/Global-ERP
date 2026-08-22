const fs = require('fs');
const path = require('path');

const componentsDir = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components');

function processFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  let changed = false;
  const lines = content.split('\n');
  const newLines = [];
  
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    
    // Skip if already has credentials or is a localhost URL or non-API fetch
    if (line.includes('credentials') || !line.includes('fetch(') || !line.includes('/api/')) {
      newLines.push(line);
      continue;
    }
    
    // Skip localhost URLs (GST service etc)
    if (line.includes('http://localhost')) {
      newLines.push(line);
      continue;
    }
    
    // Case 1: fetch with options object on same line: fetch(url, { ... })
    if (line.match(/fetch\([^,]+,\s*\{/)) {
      line = line.replace(/fetch\(([^,]+),\s*\{/, 'fetch($1, { credentials: "same-origin",');
      changed = true;
      newLines.push(line);
      continue;
    }
    
    // Case 2: fetch with just URL, closing paren on same line: fetch(url)
    if (line.match(/fetch\([^)]+\)/)) {
      // Simple GET with no options
      line = line.replace(/fetch\(([^)]+)\)/, 'fetch($1, { credentials: "same-origin" })');
      changed = true;
      newLines.push(line);
      continue;
    }
    
    // Case 3: fetch(url, { on next lines — check next line
    if (line.match(/fetch\([^,]+,\s*$/)) {
      newLines.push(line);
      // Next line should have the opening brace
      if (i + 1 < lines.length && lines[i + 1].trim().startsWith('{')) {
        i++;
        line = lines[i].replace('{', '{ credentials: "same-origin",');
        changed = true;
        newLines.push(line);
        continue;
      }
      continue;
    }
    
    // Case 4: fetch(url, \n { ... — url and options on different lines
    if (line.match(/fetch\([^)]*$/)) {
      newLines.push(line);
      // Look ahead for options object
      for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
        if (lines[j].trim().startsWith('{') && !lines[j].includes('credentials')) {
          lines[j] = lines[j].replace('{', '{ credentials: "same-origin",');
          changed = true;
          break;
        }
        if (lines[j].includes(')')) break; // closing paren found, no options
      }
      continue;
    }
    
    newLines.push(line);
  }
  
  if (changed) {
    fs.writeFileSync(filePath, newLines.join('\n'));
    console.log(`  FIXED: ${path.relative(process.cwd(), filePath)}`);
  }
}

function walkDir(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDir(full);
    } else if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) {
      processFile(full);
    }
  }
}

console.log('Fixing fetch credentials in components...\n');
walkDir(componentsDir);
console.log('\nDone.');

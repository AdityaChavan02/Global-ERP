const fs = require('fs');
const path = require('path');
function walk(dir, files = []) {
  const dirList = fs.readdirSync(dir);
  for (const file of dirList) {
    const name = path.join(dir, file);
    if (fs.statSync(name).isDirectory()) walk(name, files);
    else if (name.endsWith('.ts')) files.push(name);
  }
  return files;
}
const files = walk('./rag_backend/src/routes');
const routeRegex = /router\.(get|post|put|patch|delete)\(\s*[\`\'\"](.*?)(?:\?.*?)?[\`\'\"]/g;
const routes = [];
for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  let match;
  let filename = path.basename(file);
  while ((match = routeRegex.exec(content)) !== null) {
    let method = match[1].toUpperCase();
    let url = match[2];
    routes.push(`${filename.padEnd(25)} ${method.padEnd(6)} ${url}`);
  }
}
console.log(routes.sort().join('\n'));

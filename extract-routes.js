const fs = require('fs');
const path = require('path');
function walk(dir, files = []) {
  const dirList = fs.readdirSync(dir);
  for (const file of dirList) {
    const name = path.join(dir, file);
    if (fs.statSync(name).isDirectory()) walk(name, files);
    else if (name.endsWith('.ts') || name.endsWith('.tsx')) files.push(name);
  }
  return files;
}
const files = walk('./Frontend/src');
const routeRegex = /(?:fetch|request(?:<.*?>)?)\(\s*[\`\'\"](.*?)(?:\?.*?)?[\`\'\"]/g;
const routes = new Set();
for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  let match;
  while ((match = routeRegex.exec(content)) !== null) {
    let url = match[1];
    if (url.startsWith('/api')) url = url.replace('/api', '');
    if (url.startsWith('/')) routes.add(url);
  }
}
console.log(Array.from(routes).sort().join('\n'));

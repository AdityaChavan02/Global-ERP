const fs = require('fs');
const feStr = fs.readFileSync('frontend_routes.txt', 'utf8').split('\n').filter(Boolean);
const beStr = fs.readFileSync('backend_routes.txt', 'utf8').split('\n').filter(Boolean).map(line => {
  const parts = line.split(/\s+/);
  return { method: parts[1], url: parts[2] };
}).filter(b => b && b.url);

const missing = [];
for (const feUrl of feStr) {
  let normalizedFe = feUrl
    .replace(/\$\{encodeURIComponent\([^)]+\)\}/g, ':id')
    .replace(/\$\{[^}]+\}/g, ':id')
    .split('?')[0];
  if (normalizedFe.includes('${')) normalizedFe = normalizedFe.replace(/\$\{.*$/, '');
  let found = false;
  for (const be of beStr) {
    let normalizedBe = be.url.replace(/\/:[a-zA-Z0-9_]+/g, '/:id');
    if (normalizedFe === normalizedBe) { found = true; break; }
    if (normalizedBe.includes('*path') && normalizedFe.startsWith(normalizedBe.replace('*path', ''))) { found = true; break; }
  }
  if (!found) missing.push(feUrl + '   ->   (Normalized: ' + normalizedFe + ')');
}
console.log('Missing routes in Backend:');
console.log(missing.join('\n'));

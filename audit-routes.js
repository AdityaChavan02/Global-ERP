const fs = require('fs');
const path = require('path');

// ─── Extract all frontend API calls ───
function extractFrontendCalls(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      extractFrontendCalls(full, results);
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      const content = fs.readFileSync(full, 'utf8');
      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        
        // Match fetch("/api/...") or fetch(`/api/...`)
        const fetchMatches = line.matchAll(/fetch\(\s*[`'"]([^`'"]*\/api\/[^`'"]*)[`'"]/g);
        for (const m of fetchMatches) {
          let url = m[1];
          // Normalize template literals
          url = url.replace(/\$\{[^}]+\}/g, ':param');
          results.push({
            file: path.relative(process.cwd(), full),
            line: i + 1,
            url: url,
            raw: line.trim().substring(0, 120),
            type: 'fetch'
          });
        }
        
        // Match request("/path") or request<T>("/path") from apiClient
        const reqMatches = line.matchAll(/request(?:<[^>]*>)?\(\s*[`'"]([^`'"]+)[`'"]/g);
        for (const m of reqMatches) {
          let url = m[1];
          url = url.replace(/\$\{[^}]+\}/g, ':param');
          // These go through apiClient which prepends /api
          if (!url.startsWith('/api')) {
            url = '/api' + url;
          }
          results.push({
            file: path.relative(process.cwd(), full),
            line: i + 1,
            url: url,
            raw: line.trim().substring(0, 120),
            type: 'request'
          });
        }
      }
    }
  }
  return results;
}

// ─── Extract all backend routes ───
function extractBackendRoutes(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      extractBackendRoutes(full, results);
    } else if (entry.name.endsWith('.ts')) {
      const content = fs.readFileSync(full, 'utf8');
      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        // Match router.get/post/put/patch/delete("/path"
        const routeMatches = line.matchAll(/router\.(get|post|put|patch|delete)\(\s*[`'"]([^`'"]+)[`'"]/g);
        for (const m of routeMatches) {
          results.push({
            file: path.relative(process.cwd(), full),
            line: i + 1,
            method: m[1].toUpperCase(),
            path: m[2],
          });
        }
        // Match app.get/post/put/patch/delete("/path"
        const appMatches = line.matchAll(/app\.(get|post|put|patch|delete)\(\s*[`'"]([^`'"]+)[`'"]/g);
        for (const m of appMatches) {
          results.push({
            file: path.relative(process.cwd(), full),
            line: i + 1,
            method: m[1].toUpperCase(),
            path: m[2],
          });
        }
      }
    }
  }
  return results;
}

// ─── Extract route mounting from app.ts ───
function extractMounts(appFile) {
  const content = fs.readFileSync(appFile, 'utf8');
  const mounts = [];
  const lines = content.split('\n');
  for (const line of lines) {
    const m = line.match(/app\.use\(\s*["']([^"']+)["']\s*,\s*(\w+)/);
    if (m) {
      mounts.push({ prefix: m[1], varName: m[2] });
    }
  }
  return mounts;
}

// ─── Build full backend route map ───
function buildFullRouteMap(routesDir, appFile) {
  const mounts = extractMounts(appFile);
  const rawRoutes = extractBackendRoutes(routesDir);
  
  // Map import variable names to file prefixes
  const appContent = fs.readFileSync(appFile, 'utf8');
  const imports = {};
  for (const line of appContent.split('\n')) {
    const m = line.match(/import\s+(\w+)\s+from\s+["']\.\/routes\/([^"']+)["']/);
    if (m) {
      imports[m[1]] = m[2];
    }
  }
  
  // For each mount, find matching routes
  const fullRoutes = [];
  for (const route of rawRoutes) {
    // Find which mount prefix applies to this route file
    const routeFileName = path.basename(route.file);
    let prefix = '/api';
    
    for (const mount of mounts) {
      const importFile = imports[mount.varName];
      if (importFile && (routeFileName === importFile + '.ts' || routeFileName === importFile.replace(/\//g, '_') + '.ts')) {
        prefix = mount.prefix;
        break;
      }
    }
    
    fullRoutes.push({
      ...route,
      fullPath: prefix + route.path,
      mountPrefix: prefix,
    });
  }
  
  return fullRoutes;
}

// ─── Main ───
const frontendDir = path.join(process.cwd(), 'Frontend', 'src');
const routesDir = path.join(process.cwd(), 'rag_backend', 'src', 'routes');
const appFile = path.join(process.cwd(), 'rag_backend', 'src', 'app.ts');

const frontendCalls = extractFrontendCalls(frontendDir);
const backendRoutes = buildFullRouteMap(routesDir, appFile);

// Normalize URL for comparison
function normalizeUrl(url) {
  return url
    .replace(/\?.*$/, '')  // Remove query params
    .replace(/:[a-zA-Z]+/g, ':param')  // Normalize params
    .replace(/\/+$/, '');  // Remove trailing slash
}

// Build a set of backend route patterns
const backendPatterns = new Set();
const backendByPath = {};
for (const r of backendRoutes) {
  const normalized = normalizeUrl(r.fullPath);
  backendPatterns.add(normalized);
  if (!backendByPath[normalized]) backendByPath[normalized] = [];
  backendByPath[normalized].push(r);
}

// Check each frontend call
console.log('=== FRONTEND API CALLS vs BACKEND ROUTES ===\n');

const missing = [];
const matched = [];

for (const call of frontendCalls) {
  const normalized = normalizeUrl(call.url);
  
  // Try exact match
  if (backendPatterns.has(normalized)) {
    matched.push({ ...call, normalizedUrl: normalized });
    continue;
  }
  
  // Try param-ified match: /api/pmg/projects/:param -> /api/pmg/projects/:id
  let found = false;
  for (const pattern of backendPatterns) {
    const callParts = normalized.split('/');
    const patternParts = pattern.split('/');
    if (callParts.length === patternParts.length) {
      let match = true;
      for (let i = 0; i < callParts.length; i++) {
        if (callParts[i] !== patternParts[i] && !callParts[i].startsWith(':') && !patternParts[i].startsWith(':')) {
          match = false;
          break;
        }
      }
      if (match) {
        found = true;
        matched.push({ ...call, normalizedUrl: normalized, matchedPattern: pattern });
        break;
      }
    }
  }
  
  if (!found) {
    missing.push({ ...call, normalizedUrl: normalized });
  }
}

console.log(`Total frontend API calls found: ${frontendCalls.length}`);
console.log(`Matched to backend routes: ${matched.length}`);
console.log(`MISSING backend routes: ${missing.length}\n`);

if (missing.length > 0) {
  console.log('=== MISSING ROUTES (Frontend calls with no backend handler) ===\n');
  for (const m of missing) {
    console.log(`  ❌ ${m.normalizedUrl}`);
    console.log(`     File: ${m.file}:${m.line}`);
    console.log(`     Type: ${m.type}`);
    console.log(`     Raw:  ${m.raw}`);
    console.log('');
  }
}

// Also check for method mismatches
console.log('\n=== METHOD ANALYSIS ===\n');
for (const call of frontendCalls) {
  const line = call.raw.toLowerCase();
  let method = 'GET';
  if (line.includes('method:') || line.includes('"method"')) {
    if (line.includes('"post"') || line.includes("'post'") || line.includes('post')) method = 'POST';
    if (line.includes('"put"') || line.includes("'put'") || line.includes('put')) method = 'PUT';
    if (line.includes('"patch"') || line.includes("'patch'") || line.includes('patch')) method = 'PATCH';
    if (line.includes('"delete"') || line.includes("'delete'") || line.includes('delete')) method = 'DELETE';
  }
  
  const normalized = normalizeUrl(call.url);
  const backendMatch = backendByPath[normalized];
  if (backendMatch) {
    const methods = backendMatch.map(r => r.method);
    if (!methods.includes(method) && method !== 'GET') {
      console.log(`  ⚠️  Method mismatch: Frontend uses ${method} but backend has [${methods.join(', ')}]`);
      console.log(`     URL: ${normalized}`);
      console.log(`     File: ${call.file}:${call.line}`);
      console.log('');
    }
  }
}

// Print all backend routes for reference
console.log('\n=== ALL BACKEND ROUTES ===\n');
for (const r of backendRoutes.sort((a, b) => a.fullPath.localeCompare(b.fullPath))) {
  console.log(`  ${r.method.padEnd(7)} ${r.fullPath.padEnd(55)} ${r.file}:${r.line}`);
}

// Check for credentials issues
console.log('\n=== FETCH CALLS WITHOUT CREDENTIALS ===\n');
for (const entry of fs.readdirSync(path.join(process.cwd(), 'Frontend', 'src', 'app', 'components'), { withFileTypes: true })) {
  if (!entry.isFile() || (!entry.name.endsWith('.tsx') && !entry.name.endsWith('.ts'))) continue;
  const full = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', entry.name);
  const content = fs.readFileSync(full, 'utf8');
  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes('fetch(') && line.includes('/api/') && !line.includes('credentials')) {
      // Check next few lines for credentials
      const block = lines.slice(i, Math.min(i + 8, lines.length)).join('\n');
      if (!block.includes('credentials')) {
        console.log(`  ⚠️  ${entry.name}:${i + 1} — fetch without credentials`);
        console.log(`     ${line.trim().substring(0, 100)}`);
        console.log('');
      }
    }
  }
}

const fs = require('fs');
const path = require('path');

function processDir(dir) {
    const files = fs.readdirSync(dir);
    for (const file of files) {
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isDirectory()) {
            processDir(fullPath);
        } else if (fullPath.endsWith('Dashboard.tsx')) {
            let content = fs.readFileSync(fullPath, 'utf8');
            
            // Simple GET fetch without options
            content = content.replace(/fetch\((['"`]\/api\/[^)]+['"`])\)/g, 'fetch($1, { credentials: "same-origin" })');
            
            // Fetch with existing options object
            content = content.replace(/fetch\(([^,]+),\s*\{/g, 'fetch($1, { credentials: "same-origin",');
            
            // Deduplicate if we accidentally added it twice
            content = content.replace(/credentials:\s*['"]same-origin['"],\s*credentials:\s*['"]same-origin['"]/g, 'credentials: "same-origin"');
            
            fs.writeFileSync(fullPath, content);
            console.log(`Processed ${fullPath}`);
        }
    }
}

processDir('Frontend/src/app/components');

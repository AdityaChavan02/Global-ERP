const fs = require('fs');
const path = require('path');

function removeDuplicateCredentials(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');
  let inFetchConfig = false;
  let seenCredentials = false;
  
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes('{') && lines[i].includes('credentials: "same-origin"')) {
       // Single line object { credentials: "same-origin", credentials: "same-origin" }
       lines[i] = lines[i].replace(/credentials:\s*"same-origin"\s*,\s*credentials:\s*"same-origin"/g, 'credentials: "same-origin"');
    }
    
    // For multiline blocks
    if (lines[i].includes('fetch(') || lines[i].includes('fetch (')) {
      inFetchConfig = true;
      seenCredentials = false;
    }
    
    if (inFetchConfig) {
      if (lines[i].match(/credentials:\s*['"]same-origin['"]/)) {
        if (seenCredentials) {
          // Remove this line
          lines[i] = '';
        } else {
          seenCredentials = true;
        }
      }
      
      if (lines[i].includes('})') || lines[i].includes(')')) {
        inFetchConfig = false;
        seenCredentials = false;
      }
    }
  }
  
  // A simpler global replace for properties on consecutive lines
  let newContent = lines.join('\n');
  
  // Just aggressively remove any duplicate credentials in a block
  // A block is { ... }
  newContent = newContent.replace(/\{\s*credentials:\s*"same-origin",\s*method:/g, '{ method:');
  newContent = newContent.replace(/credentials:\s*"same-origin",\s*credentials:\s*"same-origin"/g, 'credentials: "same-origin"');
  newContent = newContent.replace(/credentials:\s*"same-origin"\s*,\s*method:/g, 'method:');
  // the exact errors are ArchitectureDashboard.tsx 168 and 203
  
  fs.writeFileSync(filePath, newContent);
}

const files = [
  'ArchitectureDashboard.tsx',
  'ElectricalDashboard.tsx',
  'hrms/OnboardingHrms.tsx',
  'MechanicalDashboard.tsx',
  'PlumbingDashboard.tsx',
  'PMGDashboard.tsx',
  'PMGFinancialTracker.tsx',
  'StructuralDashboard.tsx'
];

files.forEach(f => removeDuplicateCredentials(path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', f)));

// Also services/assetApi.ts
removeDuplicateCredentials(path.join(process.cwd(), 'Frontend', 'src', 'app', 'services', 'assetApi.ts'));

// Fix PMGDashboard WarRoomTab
let pmgFile = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', 'PMGDashboard.tsx');
let pmg = fs.readFileSync(pmgFile, 'utf8');
pmg = pmg.replace(/type WarRoomTab[\s\S]*?(?=const PMGDashboard)/, 'type WarRoomTab = "master-deliverables" | "overview" | "plan90" | "plan30" | "scrum" | "www" | "billing-collection" | "premortem" | "vendor-master";\n\n');
fs.writeFileSync(pmgFile, pmg);

console.log('Done');

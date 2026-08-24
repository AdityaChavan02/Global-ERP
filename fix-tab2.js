const fs = require('fs');
const path = require('path');
const pmgFile = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', 'PMGDashboard.tsx');
let pmg = fs.readFileSync(pmgFile, 'utf8');
pmg = pmg.replace(/type WarRoomTab =[\s\S]*?(?=const isWithinDays)/, 'type WarRoomTab = "master-deliverables" | "overview" | "plan90" | "plan30" | "scrum" | "www" | "billing-collection" | "premortem" | "vendor-master";\n\n  ');
fs.writeFileSync(pmgFile, pmg);
console.log('Fixed WarRoomTab');

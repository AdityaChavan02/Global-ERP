const fs = require('fs');
const path = require('path');
const file = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', 'PMGDashboard.tsx');
let content = fs.readFileSync(file, 'utf8');

content = content.replace(/type WarRoomTab =[\s\S]*?(?=interface ProjectOverviewItem)/, 'type WarRoomTab = "master-deliverables" | "overview" | "plan90" | "plan30" | "scrum" | "www" | "billing-collection" | "premortem" | "vendor-master";\n\n');

fs.writeFileSync(file, content);
console.log('Fixed WarRoomTab type');

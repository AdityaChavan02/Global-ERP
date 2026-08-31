const fs = require('fs');
let ls = fs.readFileSync('Frontend/src/app/components/shell/LeftSidebar.tsx', 'utf8');
ls = ls.replace(/PanelLeftOpen \} from \x22lucide-react\x22/, 'PanelLeftOpen, Building2 } from \x22lucide-react\x22');
fs.writeFileSync('Frontend/src/app/components/shell/LeftSidebar.tsx', ls);

let dh = fs.readFileSync('Frontend/src/app/components/shell/DashboardHome.tsx', 'utf8');
dh = dh.replace(/user\.department/g, 'user.department_id');
fs.writeFileSync('Frontend/src/app/components/shell/DashboardHome.tsx', dh);


const fs = require('fs');

// AdminDashboard.tsx
let ad = fs.readFileSync('Frontend/src/app/components/AdminDashboard.tsx', 'utf8');
ad = ad.replace(/employees\.find/g, 'mockEmployees.find');
ad = ad.replace(/employees\.filter/g, 'mockEmployees.filter');
fs.writeFileSync('Frontend/src/app/components/AdminDashboard.tsx', ad);

// EmployeeEditPage.tsx
let eep = fs.readFileSync('Frontend/src/app/components/hrms/EmployeeEditPage.tsx', 'utf8');
eep = eep.replace(/import\s*\{\s*adminApi\s*\}\s*from\s*['\x22]\.\.\/\.\.\/services\/adminApi['\x22];/g, '');
fs.writeFileSync('Frontend/src/app/components/hrms/EmployeeEditPage.tsx', eep);

// PMGDashboard.tsx
let pmg = fs.readFileSync('Frontend/src/app/components/PMGDashboard.tsx', 'utf8');
pmg = pmg.replace(/type\s+WarRoomTab\s*=\s*/g, 'type WarRoomTab = \x22master-deliverables\x22 | ');
fs.writeFileSync('Frontend/src/app/components/PMGDashboard.tsx', pmg);

// DashboardHome.tsx
let dh = fs.readFileSync('Frontend/src/app/components/shell/DashboardHome.tsx', 'utf8');
dh = dh.replace(/user\.department_id/g, 'user.department_id'); // wait, dh replace was user.department earlier
dh = dh.replace(/user\.department /g, 'user.department_id ');
dh = dh.replace(/user\.department\n/g, 'user.department_id\n');
dh = dh.replace(/user\.department\)/g, 'user.department_id)');
dh = dh.replace(/user\.department;/g, 'user.department_id;');
dh = dh.replace(/user\.department===/g, 'user.department_id===');
dh = dh.replace(/user\.department ===/g, 'user.department_id ===');
fs.writeFileSync('Frontend/src/app/components/shell/DashboardHome.tsx', dh);

// GlobalSearch.tsx
let gs = fs.readFileSync('Frontend/src/app/components/shell/GlobalSearch.tsx', 'utf8');
gs = gs.replace(/HR_ITEMS/g, 'HR_MANAGEMENT_ITEMS'); // restore it
fs.writeFileSync('Frontend/src/app/components/shell/GlobalSearch.tsx', gs);

// LeftSidebar.tsx
let ls = fs.readFileSync('Frontend/src/app/components/shell/LeftSidebar.tsx', 'utf8');
ls = ls.replace(/\bLandmark\b/g, 'Building2');
fs.writeFileSync('Frontend/src/app/components/shell/LeftSidebar.tsx', ls);


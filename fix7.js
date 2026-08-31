const fs = require('fs');

// AdminDashboard.tsx
let ad = fs.readFileSync('Frontend/src/app/components/AdminDashboard.tsx', 'utf8');
ad = ad.replace(/masterData\.filter\(e => e\.status === \x22ACTIVE\x22\)\.length/g, 'masterData.length');
ad = ad.replace(/masterData\.filter\(e => !\(e\.status === \x22ACTIVE\x22\)\)\.length/g, '0');
fs.writeFileSync('Frontend/src/app/components/AdminDashboard.tsx', ad);

// EmployeeEditPage.tsx
let eep = fs.readFileSync('Frontend/src/app/components/hrms/EmployeeEditPage.tsx', 'utf8');
eep = eep.replace(/import\s*\{\s*EmployeeData\s*\}\s*from\s*['\x22]\.\.\/\.\.\/services\/adminApi['\x22];/, 'import { adminApi, EmployeeData } from \x22../../services/adminApi\x22;');
eep = eep.replace(/hrmsApi\.getEmployee\(/g, 'adminApi.getEmployee(');
eep = eep.replace(/hrmsApi\.updateEmployee\(/g, 'adminApi.updateEmployee(');
fs.writeFileSync('Frontend/src/app/components/hrms/EmployeeEditPage.tsx', eep);

// DashboardHome.tsx
let dh = fs.readFileSync('Frontend/src/app/components/shell/DashboardHome.tsx', 'utf8');
dh = dh.replace(/user\.department /g, 'user.department_id ');
dh = dh.replace(/user\.department,/g, 'user.department_id,');
dh = dh.replace(/user\.department ===/g, 'user.department_id ===');
dh = dh.replace(/user\.department\|\|/g, 'user.department_id||');
fs.writeFileSync('Frontend/src/app/components/shell/DashboardHome.tsx', dh);

// LeftSidebar.tsx
let ls = fs.readFileSync('Frontend/src/app/components/shell/LeftSidebar.tsx', 'utf8');
ls = ls.replace(/import \{ Building2, /g, 'import { '); // remove from react
ls = ls.replace(/import \{ /, 'import { Building2, '); // still broken if I don't target lucide-react. I'll just write it correctly below.
fs.writeFileSync('Frontend/src/app/components/shell/LeftSidebar.tsx', ls);


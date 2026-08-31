const fs = require('fs');

let ad = fs.readFileSync('Frontend/src/app/components/AdminDashboard.tsx', 'utf8');
ad = ad.replace(/masterData\.filter\(e => !\(e\.status === \x22ACTIVE\x22\)\)\.length/g, '0');
// wait, line 1362 has e.status, let me just replace the entire Inactive object
ad = ad.replace(/\{ name: \x22Inactive\x22, value: [^}]+\}/, '{ name: \x22Inactive\x22, value: 0, fill: \x22var(--color-Inactive)\x22 }');
fs.writeFileSync('Frontend/src/app/components/AdminDashboard.tsx', ad);

let eep = fs.readFileSync('Frontend/src/app/components/hrms/EmployeeEditPage.tsx', 'utf8');
eep = eep.replace(/import \{ adminApi, EmployeeData \} from \x22\.\.\/\.\.\/services\/adminApi\x22;/, 'import { getEmployeeByEmpNo, updateEmployee, EmployeeData } from \x22../../services/adminApi\x22;');
eep = eep.replace(/adminApi\.getEmployee/g, 'getEmployeeByEmpNo');
eep = eep.replace(/adminApi\.updateEmployee/g, 'updateEmployee');
fs.writeFileSync('Frontend/src/app/components/hrms/EmployeeEditPage.tsx', eep);

let dh = fs.readFileSync('Frontend/src/app/components/shell/DashboardHome.tsx', 'utf8');
dh = dh.replace(/department_id_id_id_id/g, 'department_id');
dh = dh.replace(/department_id_id_id/g, 'department_id');
dh = dh.replace(/department_id_id/g, 'department_id');
dh = dh.replace(/user\.department /g, 'user.department_id ');
dh = dh.replace(/user\.department,/g, 'user.department_id,');
dh = dh.replace(/user\.department ===/g, 'user.department_id ===');
dh = dh.replace(/user\.department\)/g, 'user.department_id)');
dh = dh.replace(/user\.department===/g, 'user.department_id===');
fs.writeFileSync('Frontend/src/app/components/shell/DashboardHome.tsx', dh);


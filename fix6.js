const fs = require('fs');

let ad = fs.readFileSync('Frontend/src/app/components/AdminDashboard.tsx', 'utf8');
ad = ad.replace(/mockEmployees\.filter/g, 'masterData.filter');
ad = ad.replace(/e\.isActive/g, 'e.status === \x22ACTIVE\x22');
ad = ad.replace(/e\.department/g, 'e.form?.department');
fs.writeFileSync('Frontend/src/app/components/AdminDashboard.tsx', ad);

let eep = fs.readFileSync('Frontend/src/app/components/hrms/EmployeeEditPage.tsx', 'utf8');
eep = eep.replace(/adminApi,\s*/g, '');
eep = eep.replace(/employeeApi\.getEmployee\(/g, 'hrmsApi.getEmployee('); // wait, earlier I replaced adminApi.getEmployee with employeeApi, but I imported hrmsApi!
eep = eep.replace(/adminApi\.getEmployee\(/g, 'hrmsApi.getEmployee('); // in case it wasn't replaced
eep = eep.replace(/adminApi\.updateEmployee\(/g, 'hrmsApi.updateEmployee('); 
fs.writeFileSync('Frontend/src/app/components/hrms/EmployeeEditPage.tsx', eep);

let ls = fs.readFileSync('Frontend/src/app/components/shell/LeftSidebar.tsx', 'utf8');
ls = ls.replace(/import\s*\{\s*/, 'import { Building2, ');
fs.writeFileSync('Frontend/src/app/components/shell/LeftSidebar.tsx', ls);

let dh = fs.readFileSync('Frontend/src/app/components/shell/DashboardHome.tsx', 'utf8');
dh = dh.replace(/department_id_id/g, 'department_id'); // fix double replacement just in case
fs.writeFileSync('Frontend/src/app/components/shell/DashboardHome.tsx', dh);


const fs = require('fs');

// 1. AdminDashboard
let ad = fs.readFileSync('Frontend/src/app/components/AdminDashboard.tsx', 'utf8');
ad = ad.replace(/masterEmployees/g, 'employees');
fs.writeFileSync('Frontend/src/app/components/AdminDashboard.tsx', ad);

// 2. FinanceProjectBilling
let fpb = fs.readFileSync('Frontend/src/app/components/FinanceProjectBilling.tsx', 'utf8');
fpb = fpb.replace(/<PageContainer>/g, '<PageContainer title="Finance Project Billing">');
fs.writeFileSync('Frontend/src/app/components/FinanceProjectBilling.tsx', fpb);

// 3. FinanceProjectCollections
let fpc = fs.readFileSync('Frontend/src/app/components/FinanceProjectCollections.tsx', 'utf8');
fpc = fpc.replace(/<PageContainer>/g, '<PageContainer title="Finance Project Collections">');
fs.writeFileSync('Frontend/src/app/components/FinanceProjectCollections.tsx', fpc);

// 4. EmployeeEditPage
let eep = fs.readFileSync('Frontend/src/app/components/hrms/EmployeeEditPage.tsx', 'utf8');
eep = eep.replace(/import \{ adminApi \} from "\.\.\/\.\.\/services\/adminApi";/g, '');
eep = eep.replace(/adminApi\.getEmployee\(/g, 'employeeApi.getEmployee(');
fs.writeFileSync('Frontend/src/app/components/hrms/EmployeeEditPage.tsx', eep);

// 5, 6, 7. HRMS Pages breadcrumbs
let efh = fs.readFileSync('Frontend/src/app/components/hrms/ExitFeedbackHrms.tsx', 'utf8');
efh = efh.replace(/breadcrumbs=\{[^}]+\}/g, '');
fs.writeFileSync('Frontend/src/app/components/hrms/ExitFeedbackHrms.tsx', efh);

let exitForm = fs.readFileSync('Frontend/src/app/components/hrms/ExitFormHrms.tsx', 'utf8');
exitForm = exitForm.replace(/breadcrumbs=\{[^}]+\}/g, '');
fs.writeFileSync('Frontend/src/app/components/hrms/ExitFormHrms.tsx', exitForm);

let itaf = fs.readFileSync('Frontend/src/app/components/hrms/ITAssetFormHrms.tsx', 'utf8');
itaf = itaf.replace(/breadcrumbs=\{[^}]+\}/g, '');
fs.writeFileSync('Frontend/src/app/components/hrms/ITAssetFormHrms.tsx', itaf);

// 8, 9. PMGDashboard
let pmg = fs.readFileSync('Frontend/src/app/components/PMGDashboard.tsx', 'utf8');
pmg = pmg.replace(/type WarRoomTab = /g, 'type WarRoomTab = "master-deliverables" | ');
pmg = pmg.replace(/encodeURIComponent\(weekRange, \{ credentials: "same-origin" \}\)/g, 'encodeURIComponent(weekRange)');
fs.writeFileSync('Frontend/src/app/components/PMGDashboard.tsx', pmg);

// 10. DashboardHome
let dh = fs.readFileSync('Frontend/src/app/components/shell/DashboardHome.tsx', 'utf8');
dh = dh.replace(/user\.department/g, 'user.department_id');
fs.writeFileSync('Frontend/src/app/components/shell/DashboardHome.tsx', dh);

// 11. GlobalSearch
let gs = fs.readFileSync('Frontend/src/app/components/shell/GlobalSearch.tsx', 'utf8');
gs = gs.replace(/HR_MANAGEMENT_ITEMS/g, 'HR_ITEMS');
fs.writeFileSync('Frontend/src/app/components/shell/GlobalSearch.tsx', gs);

// 12. LeftSidebar
let ls = fs.readFileSync('Frontend/src/app/components/shell/LeftSidebar.tsx', 'utf8');
ls = ls.replace(/<Landmark /g, '<Building2 '); // just fallback icon
fs.writeFileSync('Frontend/src/app/components/shell/LeftSidebar.tsx', ls);

console.log("Fixed!");

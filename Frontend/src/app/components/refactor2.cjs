const fs = require('fs');
const file = 'c:/Users/tatha/ASTA/Global-ERP/Frontend/src/app/components/VendorManagementDashboard.tsx';
let content = fs.readFileSync(file, 'utf8');

// Remove allMasterVendors and related logic
content = content.replace(/const allMasterVendors = masterVendors;[\s\S]*?const totalMasterPages = Math\.ceil\(filteredMasterVendors\.length \/ MASTER_ITEMS_PER_PAGE\) \|\| 1;/g, '');

// Fix the count in the tab
content = content.replace('{ key: "masterdata", label: "Vendor Master Data", count: allMasterVendors.length },', '{ key: "masterdata", label: "Vendor Master Data" },');

fs.writeFileSync(file, content);
console.log('Cleaned up VendorManagementDashboard.tsx');

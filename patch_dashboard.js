const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'Frontend', 'src', 'app', 'components', 'VendorManagementDashboard.tsx');
let content = fs.readFileSync(filePath, 'utf8');

content = content.replace(
  /await fetchLive\(\);\s*alert\("Vendor rejected successfully!"\);/,
  `await fetchLive();\n          await fetchAuditLogs();\n          alert("Vendor rejected successfully!");`
);

content = content.replace(
  /await fetchMasterVendors\(\);\s*alert\("Vendor approved successfully!/,
  `await fetchMasterVendors();\n          await fetchAuditLogs();\n          alert("Vendor approved successfully!`
);

content = content.replace(
  /await fetchLive\(\);\s*await syncBlacklistedVendor\(\);\s*alert\("Vendor blacklisted successfully!"\);/,
  `await fetchLive();\n          await syncBlacklistedVendor();\n          await fetchAuditLogs();\n          alert("Vendor blacklisted successfully!");`
);

content = content.replace(
  /await fetchMasterVendors\(\);\s*await syncBlacklistedVendor\(\);\s*alert\("Master Vendor blacklisted successfully!"\);/,
  `await fetchMasterVendors();\n          await syncBlacklistedVendor();\n          await fetchAuditLogs();\n          alert("Master Vendor blacklisted successfully!");`
);

content = content.replace(
  /await fetchLive\(\);\s*alert\("Correction request sent to vendor successfully!"\);/,
  `await fetchLive();\n          await fetchAuditLogs();\n          alert("Correction request sent to vendor successfully!");`
);

fs.writeFileSync(filePath, content, 'utf8');
console.log("Updated Dashboard fetch calls");

const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'rag_backend', 'src', 'controllers', 'procurementController.ts');
let content = fs.readFileSync(filePath, 'utf8');

// 1. rejectVendor
if (!content.includes("logVendorAction(requestId, 'REJECTED'")) {
  content = content.replace(
    /console\.log\(`✅ Vendor \$\{requestId\} rejected with reason: \$\{rejectionReason\}`\);\s*return res\.json\(\{ success: true, data: updated \}\);/,
    `console.log(\`✅ Vendor \$\{requestId\} rejected with reason: \$\{rejectionReason\}\`);\n    await logVendorAction(requestId, 'REJECTED', rejectedBy || 'Procurement Admin', rejectionReason);\n    return res.json({ success: true, data: updated });`
  );
}

// 2. approveVendor
if (!content.includes("logVendorAction(requestId, 'APPROVED'")) {
  content = content.replace(
    /console\.log\(`✅ Vendor \$\{requestId\} approved\.\.\.`\);\s*return res\.json\(\{ success: true, data: masterVendor \}\);/,
    `console.log(\`✅ Vendor \$\{requestId\} approved...\`);\n    await logVendorAction(requestId, 'APPROVED', approvedBy || 'Procurement Admin', 'Vendor Approved');\n    return res.json({ success: true, data: masterVendor });`
  );
}

// 3. requestCorrectionFromVendor
if (!content.includes("logVendorAction(requestId, 'CORRECTION_REQUIRED'")) {
  content = content.replace(
    /console\.log\(`✅ Vendor \$\{requestId\} marked for revision\.\.\.`\);\s*return res\.json\(\{ success: true, data: updated \}\);/,
    `console.log(\`✅ Vendor \$\{requestId\} marked for revision...\`);\n    await logVendorAction(requestId, 'CORRECTION_REQUIRED', (req as any).user?.email || 'Procurement Admin', remarks);\n    return res.json({ success: true, data: updated });`
  );
}

// 4. blacklistVendor
if (!content.includes("logVendorAction(requestId, 'BLACKLISTED'")) {
  content = content.replace(
    /console\.log\(`✅ Vendor \$\{requestId\} blacklisted\.\.\.`\);\s*return res\.json\(\{ success: true, data: updated \}\);/,
    `console.log(\`✅ Vendor \$\{requestId\} blacklisted...\`);\n    await logVendorAction(requestId, 'BLACKLISTED', (req as any).body?.blacklistedBy || 'Procurement Admin', reason);\n    return res.json({ success: true, data: updated });`
  );
}

fs.writeFileSync(filePath, content, 'utf8');
console.log("Injected logVendorAction into controller methods.");

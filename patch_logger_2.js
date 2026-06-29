const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'rag_backend', 'src', 'controllers', 'procurementController.ts');
let content = fs.readFileSync(filePath, 'utf8');

// 1. approveVendor
if (!content.includes("logVendorAction(requestId, 'APPROVED'")) {
  content = content.replace(
    /console\.log\(`✅ Vendor \$\{requestId\} approved and master record upserted \(vendorId: \$\{vendorMaster\.vendorId\}\)`\);\s*return res\.json\(\{ success: true, data: vendorMaster, registrationStatus: updated\.status \}\);/,
    `console.log(\`✅ Vendor \$\{requestId\} approved and master record upserted (vendorId: \$\{vendorMaster.vendorId})\`);\n\n    await logVendorAction(requestId, 'APPROVED', approvedBy || 'Procurement Admin', 'Vendor Approved');\n\n    return res.json({ success: true, data: vendorMaster, registrationStatus: updated.status });`
  );
}

// 2. requestCorrectionFromVendor
if (!content.includes("logVendorAction(requestId, 'CORRECTION_REQUIRED'")) {
  content = content.replace(
    /return res\.json\(\{ success: true, data: updated, message: "Vendor marked for correction request and notified via email" \}\);/,
    `await logVendorAction(requestId, 'CORRECTION_REQUIRED', (req as any).user?.email || 'Procurement Admin', correctionReason);\n    return res.json({ success: true, data: updated, message: "Vendor marked for correction request and notified via email" });`
  );
}

// 3. blacklistVendor
if (!content.includes("logVendorAction(requestId, 'BLACKLISTED'")) {
  content = content.replace(
    /console\.log\(`✅ Vendor \$\{requestId\} blacklisted`\);\s*return res\.json\(\{ success: true, data: updated \}\);/,
    `console.log(\`✅ Vendor \$\{requestId\} blacklisted\`);\n    await logVendorAction(requestId, 'BLACKLISTED', (req as any).body?.blacklistedBy || 'Procurement Admin', blacklistReason);\n    return res.json({ success: true, data: updated });`
  );
}

// 4. reapproveVendor
if (!content.includes("logVendorAction(requestId, 'APPROVED', approvedBy")) {
  content = content.replace(
    /console\.log\(`✅ Vendor \$\{requestId\} re-approved successfully, assigned to Vendor ID \$\{vendorMaster\.vendorId\}`\);\s*return res\.json\(\{ success: true, data: vendorMaster, registrationStatus: updated\.status \}\);/,
    `console.log(\`✅ Vendor \$\{requestId\} re-approved successfully, assigned to Vendor ID \$\{vendorMaster.vendorId}\`);\n    await logVendorAction(requestId, 'APPROVED', approvedBy || 'Procurement Admin', \`Re-approved: \$\{reapprovalReason\}\`);\n    return res.json({ success: true, data: vendorMaster, registrationStatus: updated.status });`
  );
}

fs.writeFileSync(filePath, content, 'utf8');
console.log("Injected logVendorAction into remaining controller methods.");

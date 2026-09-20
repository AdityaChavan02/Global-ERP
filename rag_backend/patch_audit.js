const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'src', 'controllers', 'procurementController.ts');
let content = fs.readFileSync(filePath, 'utf8');

if (!content.includes('getVendorAuditLogs')) {
  const auditFunc = `\n\n// --- AUDIT LOG HELPER ---\nexport const logVendorAction = async (requestId: string, action: string, actor: string, remarks?: string, metadata?: any) => {\n  try {\n    await prisma.vendorAuditLog.create({\n      data: { registrationRequestId: requestId, action, actor, remarks, metadata }\n    });\n  } catch (err) {\n    console.error('Failed to log vendor action:', err);\n  }\n};\n\nexport const getVendorAuditLogs = async (req: Request, res: Response) => {\n  try {\n    const { requestId } = req.params;\n    const logs = await prisma.vendorAuditLog.findMany({\n      where: { registrationRequestId: requestId },\n      orderBy: { createdAt: 'desc' }\n    });\n    res.status(200).json({ success: true, data: logs });\n  } catch (error) {\n    console.error('Error fetching audit logs:', error);\n    res.status(500).json({ success: false, error: 'Failed to fetch logs' });\n  }\n};\n`;
  content += auditFunc;
}

// Inject logs
content = content.replace(
  /(status:\s*['"]Submitted['"][\s\S]*?prisma\.vendorRegistrationRequest\.update[\s\S]*?})/,
  `$1\n    await logVendorAction(requestId, 'SUBMITTED', 'Vendor');`
);

content = content.replace(
  /(status:\s*['"]Rejected['"][\s\S]*?prisma\.vendorRegistrationRequest\.update[\s\S]*?})/,
  `$1\n    await logVendorAction(requestId, 'REJECTED', (req as any).user?.email || 'Admin', rejectionReason);`
);

content = content.replace(
  /(status:\s*['"]Approved['"][\s\S]*?prisma\.vendorRegistrationRequest\.update[\s\S]*?})/,
  `$1\n    await logVendorAction(requestId, 'APPROVED', (req as any).user?.email || 'Admin', 'Vendor Approved');`
);

content = content.replace(
  /(status:\s*['"]Revise['"][\s\S]*?prisma\.vendorRegistrationRequest\.update[\s\S]*?})/,
  `$1\n    await logVendorAction(requestId, 'CORRECTION_REQUESTED', (req as any).user?.email || 'Admin', (req.body as any).correctionRemarks);`
);

content = content.replace(
  /(status:\s*['"]Blacklisted['"][\s\S]*?prisma\.vendorRegistrationRequest\.update[\s\S]*?})/,
  `$1\n    await logVendorAction(requestId, 'BLACKLISTED', (req as any).user?.email || 'Admin', (req.body as any).blacklistReason);`
);

fs.writeFileSync(filePath, content, 'utf8');
console.log('Patched procurementController.ts');

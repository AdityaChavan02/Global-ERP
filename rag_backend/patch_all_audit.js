const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'src', 'controllers', 'procurementController.ts');
let content = fs.readFileSync(filePath, 'utf8');

if (!content.includes('getAllVendorAuditLogs')) {
  const auditFunc = `\nexport const getAllVendorAuditLogs = async (req: Request, res: Response) => {\n  try {\n    const logs = await prisma.vendorAuditLog.findMany({\n      orderBy: { createdAt: 'desc' },\n      include: { registrationRequest: { select: { vendorCompany: true, vendorEmail: true } } }\n    });\n    res.status(200).json({ success: true, data: logs });\n  } catch (error) {\n    console.error('Error fetching all audit logs:', error);\n    res.status(500).json({ success: false, error: 'Failed to fetch logs' });\n  }\n};\n`;
  content += auditFunc;
  fs.writeFileSync(filePath, content, 'utf8');
}
console.log("Patched");

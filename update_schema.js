const fs = require('fs');
const path = require('path');

const schemaPath = path.join(process.cwd(), 'rag_backend', 'prisma', 'schema.prisma');
let content = fs.readFileSync(schemaPath, 'utf8');

// Add DataFlag model
const dataFlagModel = `
model DataFlag {
  id          String   @id @default(uuid())
  entityType  String   // e.g., 'BillingEntry', 'Deliverable'
  entityId    String   // ID of the flagged item
  field       String?  // Optional specific field flagged
  remark      String   // Reason for flagging
  flaggedBy   String   // User ID or Department who flagged it
  targetDept  String   // Department responsible for fixing it
  status      String   @default("OPEN") // OPEN, RESOLVED
  resolvedAt  DateTime?
  resolvedBy  String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@map("data_flags")
}
`;

if (!content.includes('model DataFlag')) {
  content += dataFlagModel;
}

// Add clientScope to PmgProject
content = content.replace(
  /model PmgProject \{[\s\S]*?status\s+String\s+@default\("active"\)/,
  match => match + '\n  clientScope      Json?    @map("client_scope")'
);

fs.writeFileSync(schemaPath, content);
console.log("Schema updated.");

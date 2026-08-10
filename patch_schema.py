import os

bak_path = r"c:\Users\KIIT0001\globalerp\Global-ERP\rag_backend\prisma\schema.prisma.bak"
output_path = r"c:\Users\KIIT0001\globalerp\Global-ERP\rag_backend\prisma\schema.prisma"

with open(bak_path, 'r', encoding='utf-8') as f:
    schema_content = f.read()

models_to_append = """

model AuditLog {
  id            String   @id @default(uuid())
  userId        Int?
  employeeName  String?
  department    String?
  designation   String?
  action        String
  moduleName    String
  recordId      String?
  previousValue Json?
  newValue      Json?
  ipAddress     String?
  userAgent     String?
  createdAt     DateTime @default(now())

  @@index([userId])
  @@index([action])
  @@index([moduleName])
  @@index([recordId])
  @@index([createdAt])
  @@map("audit_logs")
}

model TravelClaim {
  id              String   @id @default(uuid())
  employeeCode    String   @map("employee_code")
  employeeName    String   @map("employee_name")
  projectCode     String   @map("project_code")
  projectName     String   @map("project_name")
  department      String
  expenseDate     String   @map("expense_date")
  expenseType     String   @map("expense_type")
  fromLocation    String   @map("from_location")
  toLocation      String   @map("to_location")
  purpose         String
  expenseAmount   Float    @map("expense_amount")
  clientBillable  String   @default("Yes") @map("client_billable")
  status          String   @default("Approved")
  created_at      DateTime @default(now())
  updated_at      DateTime @updatedAt

  @@map("travel_claims")
}

model PmgProject {
  id            String   @id @default(uuid())
  srNo          Int      @default(1)
  projectId     String   @unique
  projectName   String
  architecture  Int      @default(0)
  structural    Int      @default(0)
  mechanical    Int      @default(0)
  electrical    Int      @default(0)
  pheFf         Int      @default(0)
  totalDrawings Int      @default(0)
  created_at    DateTime @default(now())
  updated_at    DateTime @updatedAt

  @@map("pmg_projects")
}

model PmgScrumTask {
  id          String   @id @default(uuid())
  projectId   String   @map("project_id")
  projectName String   @map("project_name")
  task        String
  department  String
  assignedTo  String   @map("assigned_to")
  dueDate     String?  @map("due_date")
  status      String   @default("TO DO")
  source      String   @default("manual") @map("source")       // "manual" | "auto_deadline"
  deliverableId String? @map("deliverable_id")                  // Link to PmgDeliverable if auto-generated
  movedBy     String?  @map("moved_by")                         // "Architecture HOD", "Structural HOD", etc.
  created_at  DateTime @default(now())
  updated_at  DateTime @updatedAt

  @@map("pmg_scrum_tasks")
}

model PmgPremortem {
  id                   String   @id @default(uuid())
  srNo                 Int      @default(1)
  projectId            String   @map("project_id")
  projectName          String   @map("project_name")
  riskDescription      String   @map("risk_description")
  potentialFailureMode String   @map("potential_failure_mode")
  severity             String   @default("Medium")
  mitigationPlan       String   @map("mitigation_plan")
  owner                String
  targetDate           String?  @map("target_date")
  created_at           DateTime @default(now())
  updated_at           DateTime @updatedAt

  @@map("pmg_premortems")
}

model PmgWwwItem {
  id          String   @id @default(uuid())
  srNo        Int      @default(1)
  projectId   String   @map("project_id")
  projectName String   @map("project_name")
  what        String
  byWhen      String   @map("by_when")
  byWho       String   @map("by_who")
  status      String   @default("Pending")
  created_at  DateTime @default(now())
  updated_at  DateTime @updatedAt

  @@map("pmg_www_items")
}

model PmgDeliverable {
  id          String   @id @default(uuid())
  srNo          Int      @default(1)
  drawingNo   String   @map("drawing_no")
  description String
  department  String   // 'Architecture' | 'Structural' | 'Mechanical' | 'Electrical' | 'PHE&FF'
  projectId   String   @map("project_id")
  projectName String   @map("project_name")
  deadline    String?  @map("deadline")
  deadlineSetBy String? @map("deadline_set_by")   // e.g. "Architecture HOD", "Structural HOD"
  status      String   @default("Pending")
  created_at  DateTime @default(now())
  updated_at  DateTime @updatedAt

  @@map("pmg_deliverables")
}
"""

with open(output_path, 'w', encoding='utf-8') as f:
    f.write(schema_content + models_to_append)

print("Successfully patched schema.prisma with PMG and Audit models!")

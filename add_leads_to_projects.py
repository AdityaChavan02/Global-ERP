import os

schema_path = r'c:\Users\KIIT0001\globalerp\Global-ERP\rag_backend\prisma\schema.prisma'

with open(schema_path, 'r', encoding='utf-8') as f:
    content = f.read()

# Let's locate PmgProject and add the lead fields
target = """model PmgProject {
  id            String   @id @default(uuid())
  srNo          Int      @default(1)
  projectId     String   @unique
  projectName   String
  architecture  Int      @default(0)
  structural    Int      @default(0)
  mechanical    Int      @default(0)
  electrical    Int      @default(0)
  pheFf         Int      @default(0)
  totalDrawings Int      @default(0)"""

replacement = """model PmgProject {
  id               String   @id @default(uuid())
  srNo             Int      @default(1)
  projectId        String   @unique
  projectName      String
  architecture     Int      @default(0)
  structural       Int      @default(0)
  mechanical       Int      @default(0)
  electrical       Int      @default(0)
  pheFf            Int      @default(0)
  totalDrawings    Int      @default(0)
  leadArchitecture String?  @default("Rohit Sharma")
  leadStructural   String?  @default("Arjun Mehta")
  leadMechanical   String?  @default("Karan Singh")
  leadElectrical   String?  @default("Pooja Nair")
  leadPheFf        String?  @default("Amit Patel")"""

if target in content:
    content = content.replace(target, replacement)
    with open(schema_path, 'w', encoding='utf-8') as f:
        f.write(content)
    print("Successfully patched schema.prisma with department lead fields!")
else:
    # Let's try matching with LF only
    content_lf = content.replace('\r\n', '\n')
    target_lf = target.replace('\r\n', '\n')
    replacement_lf = replacement.replace('\r\n', '\n')
    if target_lf in content_lf:
        content_lf = content_lf.replace(target_lf, replacement_lf)
        with open(schema_path, 'w', encoding='utf-8') as f:
            f.write(content_lf)
        print("Successfully patched schema.prisma (LF format) with department lead fields!")
    else:
        print("Error: Could not find PmgProject model block in schema.prisma!")

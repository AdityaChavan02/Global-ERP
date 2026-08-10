import json

transcript_path = r"C:\Users\KIIT0001\.gemini\antigravity\brain\b4928ced-e9fa-4d48-a569-3edb2abf182a\.system_generated\logs\transcript_full.jsonl"
output_path = r"c:\Users\KIIT0001\globalerp\Global-ERP\rag_backend\prisma\schema.prisma"

lines_dict = {}

def process_content(content):
    lines = content.split('\n')
    for line in lines:
        line_clean = line.strip('\r\n')
        # Find first colon
        parts = line_clean.split(':', 1)
        if len(parts) == 2 and parts[0].strip().isdigit():
            line_num = int(parts[0].strip())
            line_val = parts[1]
            # Remove the single leading space that is added before the code line
            if line_val.startswith(' '):
                line_val = line_val[1:]
            lines_dict[line_num] = line_val

with open(transcript_path, 'r', encoding='utf-8', errors='ignore') as f:
    for line in f:
        try:
            data = json.loads(line)
            step_index = data.get("step_index")
            if step_index in [40, 108]:
                content = data.get("content", "")
                process_content(content)
        except Exception as e:
            print("Error parsing line:", e)

if lines_dict:
    # Sort by line number
    sorted_lines = sorted(lines_dict.keys())
    max_line = max(sorted_lines)
    print(f"Extracted {len(lines_dict)} lines from steps 40 and 108. Max line index: {max_line}")
    
    schema_content = []
    missing_count = 0
    for i in range(1, max_line + 1):
        if i in lines_dict:
            schema_content.append(lines_dict[i])
        else:
            missing_count += 1
            schema_content.append("")
            
    if missing_count > 0:
        print(f"Warning: {missing_count} lines were missing!")
        
    schema_text = "\n".join(schema_content)
    
    # Check if 'source' or 'deliverableId' is already in the extracted schema
    if "deliverable_id" not in schema_text:
        print("Applying Phase 1 additions (PmgScrumTask & PmgDeliverable updates)...")
        # 1. PmgScrumTask updates
        scrum_task_target = """  dueDate     String?  @map("due_date")
  status      String   @default("TO DO")
  created_at  DateTime @default(now())
  updated_at  DateTime @updatedAt

  @@map("pmg_scrum_tasks")"""
        
        scrum_task_repl = """  dueDate     String?  @map("due_date")
  status      String   @default("TO DO")
  source      String   @default("manual") @map("source")       // "manual" | "auto_deadline"
  deliverableId String? @map("deliverable_id")                  // Link to PmgDeliverable if auto-generated
  movedBy     String?  @map("moved_by")                         // "Architecture HOD", "Structural HOD", etc.
  created_at  DateTime @default(now())
  updated_at  DateTime @updatedAt

  @@map("pmg_scrum_tasks")"""
        
        # 2. PmgDeliverable updates
        deliverable_target = """  deadline    String?  @map("deadline")
  status      String   @default("Pending")
  created_at  DateTime @default(now())
  updated_at  DateTime @updatedAt

  @@map("pmg_deliverables")"""
        
        deliverable_repl = """  deadline    String?  @map("deadline")
  deadlineSetBy String? @map("deadline_set_by")   // e.g. "Architecture HOD", "Structural HOD"
  status      String   @default("Pending")
  created_at  DateTime @default(now())
  updated_at  DateTime @updatedAt

  @@map("pmg_deliverables")"""
        
        schema_text_lf = schema_text.replace('\r\n', '\n')
        schema_text_lf = schema_text_lf.replace(scrum_task_target.replace('\r\n', '\n'), scrum_task_repl.replace('\r\n', '\n'))
        schema_text_lf = schema_text_lf.replace(deliverable_target.replace('\r\n', '\n'), deliverable_repl.replace('\r\n', '\n'))
        schema_text = schema_text_lf
        
    with open(output_path, 'w', encoding='utf-8') as out:
        out.write(schema_text)
    print(f"Successfully saved schema.prisma to: {output_path}")
else:
    print("No lines could be extracted from step 40 and 108.")

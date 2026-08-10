import json
import re

transcript_path = r"C:\Users\KIIT0001\.gemini\antigravity\brain\b4928ced-e9fa-4d48-a569-3edb2abf182a\.system_generated\logs\transcript_full.jsonl"
output_path = r"c:\Users\KIIT0001\globalerp\Global-ERP\rag_backend\prisma\schema.prisma"

lines_dict = {}

with open(transcript_path, 'r', encoding='utf-8', errors='ignore') as f:
    for line in f:
        try:
            data = json.loads(line)
            # We look for any content containing the prisma schema lines
            content = data.get("content", "")
            if not content:
                continue
                
            # Find lines in format: <line_number>: <original_line>
            matches = re.findall(r'^(\d+):\s*(.*)$', content, re.MULTILINE)
            if matches:
                for line_num_str, line_content in matches:
                    line_num = int(line_num_str)
                    # If this is from the view of lines 796-863 or 1-800
                    lines_dict[line_num] = line_content
        except Exception:
            pass

if lines_dict:
    # Sort by line number
    sorted_lines = sorted(lines_dict.keys())
    max_line = max(sorted_lines)
    print(f"Extracted {len(lines_dict)} lines from transcript. Max line index: {max_line}")
    
    # Fill in any missing lines from the current file if needed
    # (though lines_dict should cover everything up to 863)
    schema_content = []
    for i in range(1, max_line + 1):
        if i in lines_dict:
            schema_content.append(lines_dict[i])
        else:
            print(f"Warning: Line {i} is missing!")
            schema_content.append("")
            
    schema_text = "\n".join(schema_content)
    
    # Let's also verify if there were any later edits on top of this schema
    # (e.g. multi_replace_file_content at step 109 adding source, deliverableId, movedBy, deadlineSetBy)
    # Let's apply those manually or via script if they are missing
    
    # Check if 'source' or 'deliverableId' is already in the extracted schema
    if "deliverable_id" not in schema_text:
        print("Applying Phase 1 additions (PmgScrumTask & PmgDeliverable updates)...")
        # Let's apply the updates from step 109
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
    print("No lines could be extracted from the transcript.")

import os
import json
import re
from datetime import datetime

brain_dir = r"C:\Users\KIIT0001\.gemini\antigravity\brain"
output_file = r"c:\Users\KIIT0001\globalerp\Global-ERP\rag_backend\prisma\schema.prisma"

# Backup the current schema first
if os.path.exists(output_file):
    with open(output_file, 'r', encoding='utf-8') as f:
        current_schema = f.read()
    with open(output_file + '.bak', 'w', encoding='utf-8') as f:
        f.write(current_schema)
    print("Backed up current schema.prisma to schema.prisma.bak")

tool_calls = []

# Walk through all directories in brain_dir
for root, dirs, files in os.walk(brain_dir):
    for file in files:
        if file == "transcript_full.jsonl":
            path = os.path.join(root, file)
            try:
                with open(path, "r", encoding="utf-8", errors="ignore") as f:
                    for line_num, line in enumerate(f):
                        try:
                            data = json.loads(line)
                            
                            timestamp_str = data.get("created_at") or data.get("timestamp")
                            if not timestamp_str:
                                continue
                                
                            timestamp_str = timestamp_str.replace('Z', '')
                            timestamp = datetime.strptime(timestamp_str.split('.')[0], "%Y-%m-%dT%H:%M:%S")
                            
                            if "tool_calls" in data:
                                for call in data["tool_calls"]:
                                    name = call.get("name") or call.get("function", {}).get("name")
                                    args_raw = call.get("args") or call.get("function", {}).get("arguments")
                                    if isinstance(args_raw, str):
                                        args = json.loads(args_raw)
                                    else:
                                        args = args_raw
                                        
                                    if not args:
                                        continue
                                        
                                    target_file = args.get("TargetFile", "")
                                    if "schema.prisma" in target_file:
                                        tool_calls.append({
                                            "timestamp": timestamp,
                                            "name": name,
                                            "args": args,
                                            "source": f"{path} (line {line_num})"
                                        })
                        except Exception:
                            pass
            except Exception as e:
                print(f"Error reading {path}: {e}")

# Sort tool calls chronologically
tool_calls.sort(key=lambda x: x["timestamp"])

print(f"Collected {len(tool_calls)} total tool calls targeting schema.prisma.")

# Start with the original clean schema.prisma from Git HEAD
import subprocess
try:
    file_state = subprocess.check_output(['git', 'show', 'HEAD:rag_backend/prisma/schema.prisma']).decode('utf-8', errors='ignore')
    print("Started reconstruction from Git HEAD version of schema.prisma.")
except Exception as e:
    file_state = ""
    print("Could not get HEAD version, starting from empty:", e)

def apply_replace(state, target, replacement):
    if not target:
        return replacement
    # Clean CRLF/LF mismatch
    state_lf = state.replace('\r\n', '\n')
    target_lf = target.replace('\r\n', '\n')
    replacement_lf = replacement.replace('\r\n', '\n')
    
    if target_lf in state_lf:
        state_lf = state_lf.replace(target_lf, replacement_lf, 1)
        if '\r\n' in state:
            return state_lf.replace('\n', '\r\n')
        return state_lf
    else:
        # Loose match ignoring all whitespace
        state_clean = re.sub(r'\s+', '', state)
        target_clean = re.sub(r'\s+', '', target)
        if target_clean in state_clean:
            print("  [Loose match found but skipped to prevent corruption]")
        print(f"  Warning: Target content not found in state!")
        return state

for idx, call in enumerate(tool_calls):
    name = call["name"]
    args = call["args"]
    timestamp = call["timestamp"]
    source = call["source"]
    
    print(f"[{idx+1}/{len(tool_calls)}] {timestamp} | {name} | Source: {source}")
    
    if name == "write_to_file":
        code_content = args.get("CodeContent", "")
        overwrite = args.get("Overwrite", False)
        if overwrite or not file_state:
            file_state = code_content
            print(f"  Initialized file state with {len(file_state)} chars")
            
    elif name == "replace_file_content":
        target = args.get("TargetContent", "")
        replacement = args.get("ReplacementContent", "")
        file_state = apply_replace(file_state, target, replacement)
        print(f"  Current size: {len(file_state)} chars")
        
    elif name == "multi_replace_file_content":
        chunks = args.get("ReplacementChunks", [])
        for chunk in chunks:
            target = chunk.get("TargetContent", "")
            replacement = chunk.get("ReplacementContent", "")
            file_state = apply_replace(file_state, target, replacement)
        print(f"  Current size: {len(file_state)} chars")

if file_state:
    with open(output_file, 'w', encoding='utf-8') as out:
        out.write(file_state)
    line_count = file_state.count('\n')
    print(f"\nSuccessfully reconstructed schema.prisma! Size: {len(file_state)} chars ({line_count} lines)")
    print(f"Saved to: {output_file}")
else:
    print("\nCould not reconstruct schema.prisma.")

import os
import json

brain_dir = r"C:\Users\KIIT0001\.gemini\antigravity\brain"
found = False

for root, dirs, files in os.walk(brain_dir):
    for file in files:
        if file == "overview.txt":
            log_path = os.path.join(root, file)
            print("Scanning:", log_path)
            try:
                with open(log_path, 'r', encoding='utf-8') as f:
                    for idx, line in enumerate(f):
                        if "COMPANY Design Pvt Ltd" in line:
                            print(f"Match found in {log_path} at line {idx+1}")
                            try:
                                data = json.loads(line)
                                content = data.get("content", "")
                                print(f"Content length: {len(content)}")
                                # Let's see if this content contains the full HTML (we know it should be ~30KB)
                                if len(content) > 10000:
                                    print("Found the untruncated template!")
                                    out_path = r"c:\Users\KIIT0001\globalerp\Global-ERP\untruncated_template.html"
                                    with open(out_path, 'w', encoding='utf-8') as out_f:
                                        out_f.write(content)
                                    print("Wrote template to:", out_path)
                                    found = True
                                    break
                            except Exception as e:
                                print("Error loading JSON:", e)
                    if found:
                        break
            except Exception as e:
                print("Error reading file:", e)
    if found:
        break

if not found:
    print("Could not find any untruncated match.")

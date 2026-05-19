import os

log_path = r"C:\Users\KIIT0001\.gemini\antigravity\brain\d82ec0ec-1407-45d1-a1b0-10e5dbbfb18c\.system_generated\logs\overview.txt"

with open(log_path, 'r', encoding='utf-8') as f:
    lines = f.readlines()
    print("Total lines in overview.txt:", len(lines))
    if len(lines) >= 419:
        print("Line 419 length:", len(lines[418]))
        print("Line 419 starts with:", lines[418][:300])
        print("Line 419 ends with:", lines[418][-300:])

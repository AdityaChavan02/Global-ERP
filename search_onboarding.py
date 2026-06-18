import os
import re

def search(directory, pattern):
    regex = re.compile(pattern, re.IGNORECASE)
    for root, dirs, files in os.walk(directory):
        if 'node_modules' in root or '.git' in root:
            continue
        for file in files:
            if not file.endswith(('.ts', '.tsx', '.js', '.py')):
                continue
            path = os.path.join(root, file)
            try:
                with open(path, 'r', encoding='utf-8') as f:
                    for i, line in enumerate(f):
                        if regex.search(line):
                            print(f"{path}:{i+1}: {line.strip()[:150]}")
            except Exception:
                pass

print("BACKEND SEARCH:")
search('c:/Users/KIIT0001/globalerp/Global-ERP/rag_backend', 'onboarding')
print("\nADMINDASHBOARD SEARCH:")
search('c:/Users/KIIT0001/globalerp/Global-ERP/Frontend/src/app/components', 'onboarding')

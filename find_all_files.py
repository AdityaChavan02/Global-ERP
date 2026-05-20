import os

frontend_dir = r"c:\Users\KIIT0001\globalerp\Global-ERP\Frontend"

for root, dirs, files in os.walk(frontend_dir):
    for file in files:
        if "onboarding" in file.lower():
            print(os.path.join(root, file))

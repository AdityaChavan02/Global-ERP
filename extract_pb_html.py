pb_path = r"C:\Users\KIIT0001\.gemini\antigravity\conversations\d82ec0ec-1407-45d1-a1b0-10e5dbbfb18c.pb"

with open(pb_path, 'rb') as f:
    content = f.read()

print("Content length in bytes:", len(content))
for term in [b"COMPANY", b"company", b"btn-print", b"yellow-th", b"DOJ", b"doj"]:
    idx = content.find(term)
    print(f"Term '{term.decode()}' found at index:", idx)
    if idx != -1:
        print("Surrounding bytes:", content[max(0, idx-50):idx+100])
        break

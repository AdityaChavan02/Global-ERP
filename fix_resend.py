#!/usr/bin/env python3
import os

file_path = r"Frontend\src\app\components\VendorManagementDashboard.tsx"

# Read the file
with open(file_path, 'r', encoding='utf-8') as f:
    content = f.read()

# Find the pattern and replace
# First, let's search for the specific section
if 'const updated = vendors.map((v) =>' in content and 'Revisions Requested' in content:
    print("Found the pattern to replace")
    
    # Replace the old pattern with the new one
    old = """const updated = vendors.map((v) =>
                     v.id === selectedVendor.id ? { ...v, status: "Revisions Requested" as const, rejectionReason: fullReason } : v
                   );
                   setVendors(updated);
                   localStorage.setItem("vendorRegistrations", JSON.stringify(updated));
                   setShowResendModal(false);
                   setSelectedVendor(null);
                   setResendComments("");
                   setResendIssues([]);"""
    
    new = """// Call the backend API to request correction
                   (async () => {
                     try {
                       console.log(\`📝 Requesting correction from vendor \${selectedVendor?.id} with reason: \${fullReason}\`);
                       const resp = await requestCorrectionFromVendor(selectedVendor?.id || "", fullReason, selectedVendor?.email || "");
                       if (resp?.success || resp?.data) {
                         console.log(\`✅ Correction requested successfully\`);
                         // Trigger a refetch of the live vendors
                         setLiveLoaded(false);
                         alert("Correction request sent successfully! Vendor has been notified and will appear in the Active Onboarding queue.");
                       }
                     } catch (error) {
                       console.error(\`❌ Error requesting correction:\`, error);
                       alert("Failed to request correction. Please try again.");
                     } finally {
                       setShowResendModal(false);
                       setSelectedVendor(null);
                       setResendComments("");
                       setResendIssues([]);
                     }
                   })();"""
    
    # Check if old pattern exists exactly
    if old in content:
        print("Exact pattern found")
        content = content.replace(old, new)
    else:
        # Try with different spacing
        import re
        # Match the pattern more flexibly
        pattern = r'const updated = vendors\.map\(\(v\)\s*=>\s*v\.id === selectedVendor\.id \? \{[^}]+status: "Revisions Requested"[^}]+rejectionReason: fullReason\s*\}\s*:\s*v\s*\);\s*setVendors\(updated\);\s*localStorage\.setItem\("vendorRegistrations", JSON\.stringify\(updated\)\);\s*setShowResendModal\(false\);\s*setSelectedVendor\(null\);\s*setResendComments\("");\s*setResendIssues\(\[\]\);'
        
        if re.search(pattern, content, re.DOTALL):
            print("Regex pattern matched")
            content = re.sub(pattern, new, content, flags=re.DOTALL)
        else:
            print("Pattern not found - file may have different formatting")
            # Print surrounding content for debugging
            idx = content.find('const updated = vendors.map')
            if idx != -1:
                print("Found 'const updated = vendors.map' at position", idx)
                print("Context:")
                print(content[idx:idx+500])
            else:
                print("Cannot find the pattern in the file")
                exit(1)

    # Write the file back
    with open(file_path, 'w', encoding='utf-8') as f:
        f.write(content)
    
    print("File updated successfully")
else:
    print("Could not find the pattern to replace")
    exit(1)

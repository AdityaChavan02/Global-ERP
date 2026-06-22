const fs = require('fs');
const path = 'Frontend/src/app/components/VendorManagementDashboard.tsx';
let content = fs.readFileSync(path, 'utf8');

const funcsToExtract = [
  'DocumentViewerModal',
  'VendorDetailContent',
  'VendorDetailSection',
  'VendorDetailField',
  'DocumentRow',
  'GstVerificationFlow',
  'MasterVendorDetailScreen'
];

let newSharedFile = 'import React, { useState } from "react";\n';
newSharedFile += 'import { X, FileText, CheckCircle, AlertCircle, Eye, Download, Printer, Save, MapPin } from "lucide-react";\n';
newSharedFile += 'import { VendorRegistration, MasterVendor } from "../types/vendor";\n';
newSharedFile += 'import { updateVendorMaster, requestCorrectionFromVendor, getOnboardingVendors } from "../services/procurementApi";\n\n';

funcsToExtract.forEach(funcName => {
  const startRegex = new RegExp('function ' + funcName + '\\s*\\(', 'g');
  const match = startRegex.exec(content);
  if (match) {
    let startIndex = match.index;
    let braceCount = 0;
    let endIndex = -1;
    let inString = false;
    let stringChar = '';
    
    for (let i = startIndex; i < content.length; i++) {
      const char = content[i];
      if ((char === "'" || char === '"' || char === '`') && content[i-1] !== '\\') {
        if (!inString) {
          inString = true;
          stringChar = char;
        } else if (char === stringChar) {
          inString = false;
        }
      }
      if (!inString) {
        if (char === '{') braceCount++;
        else if (char === '}') {
          braceCount--;
          if (braceCount === 0) {
            endIndex = i;
            break;
          }
        }
      }
    }
    
    if (endIndex !== -1) {
      const funcBody = content.substring(startIndex, endIndex + 1);
      newSharedFile += 'export ' + funcBody + '\n\n';
      // Replace with empty space of the exact length to keep line numbers intact during extraction loop
      const spaces = ' '.repeat(endIndex + 1 - startIndex);
      content = content.substring(0, startIndex) + spaces + content.substring(endIndex + 1);
    }
  }
});

// Now remove the spaces we added
funcsToExtract.forEach(funcName => {
  content = content.replace(new RegExp('^\\s+$', 'gm'), '');
});

fs.writeFileSync('Frontend/src/app/components/VendorSharedDetail.tsx', newSharedFile);
fs.writeFileSync('Frontend/src/app/components/VendorManagementDashboard.tsx', content);

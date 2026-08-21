const fs = require('fs');
let content = fs.readFileSync('Frontend/src/app/components/AdminDashboard.tsx', 'utf8');

// Remove OnboardingFormModal
content = content.replace(/\{reviewOpen\s*&&\s*activeSubmission\s*&&\s*\([\s\S]*?showEmployeeNumber=\{true\}\s*\/>\n\s*\)\}/, '');

// Remove OfferLetterForm
content = content.replace(/\{offerLetterFormOpen\s*&&\s*\([\s\S]*?\}\n\s*\/>\n\s*\)\}/, '');

// Remove OfferLetterOutput
content = content.replace(/\{offerLetterData\s*&&\s*\([\s\S]*?\}\n\s*\/>\n\s*\)\}/, '');

// Add buildPayslipHtml import
if (!content.includes('buildPayslipHtml')) {
    content = content.replace('import { Calculator', 'import { buildPayslipHtml } from \"../utils/hrDocumentBuilders\";\nimport { Calculator');
}

fs.writeFileSync('Frontend/src/app/components/AdminDashboard.tsx', content);

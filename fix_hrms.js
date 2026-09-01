const fs = require('fs');
const file = 'c:/Users/Aditya/Desktop/globalerp/Frontend/src/app/components/hrms/PayslipGenerationHrms.tsx';
let content = fs.readFileSync(file, 'utf8');

// The problematic line is around 862:
// downloadHtmlAsPdf(buildPayslipHtml(payslipData), "Payslip.pdf");
// } catch (e: any) {

content = content.replace(
  'downloadHtmlAsPdf(buildPayslipHtml(payslipData), "Payslip.pdf");\n                    } catch (e: any)',
  'downloadHtmlAsPdf(buildPayslipHtml(data), "Payslip.pdf");\n                    } catch (e: any)'
);

fs.writeFileSync(file, content, 'utf8');

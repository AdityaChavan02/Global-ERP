import pdf from "html-pdf-node";
import { sendEmail } from "./mailService";

export const sendPayslipEmail = async (
    email: string,
    employeeName: string,
    empNo: string,
    payMonth: number,
    payYear: number,
    payslipData: any
) => {
    try {
        const monthNames = [
            "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December"
        ];
        const monthName = monthNames[payMonth - 1];

        // 1. Build the HTML template (server-side equivalent of buildPayslipHtml)
        const html = `
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body { font-family: Arial, sans-serif; color: #333; margin: 0; padding: 20px; }
                .payslip-container { max-width: 800px; margin: auto; border: 1px solid #ccc; padding: 20px; }
                .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 20px; }
                .header h1 { margin: 0; color: #010073; }
                .details-table, .salary-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
                .details-table td, .salary-table th, .salary-table td { border: 1px solid #ccc; padding: 8px; text-align: left; }
                .salary-table th { background-color: #f5f5f5; }
                .net-pay { font-size: 1.2em; font-weight: bold; text-align: right; margin-top: 20px; }
                .footer { text-align: center; margin-top: 30px; font-size: 0.9em; color: #777; border-top: 1px solid #ccc; padding-top: 10px; }
            </style>
        </head>
        <body>
            <div class="payslip-container">
                <div class="header">
                    <h1>Global-ERP</h1>
                    <h2>Payslip for ${monthName} ${payYear}</h2>
                </div>
                
                <table class="details-table">
                    <tr>
                        <td><strong>Employee Name:</strong> ${employeeName}</td>
                        <td><strong>Employee No:</strong> ${empNo}</td>
                    </tr>
                    <tr>
                        <td><strong>Designation:</strong> ${payslipData.designation || "N/A"}</td>
                        <td><strong>Department:</strong> ${payslipData.department || "N/A"}</td>
                    </tr>
                    <tr>
                        <td><strong>Total Days:</strong> ${payslipData.totalDays}</td>
                        <td><strong>LOP Days:</strong> ${payslipData.lopDays}</td>
                    </tr>
                    <tr>
                        <td><strong>Paid Days:</strong> ${payslipData.paidDays}</td>
                        <td></td>
                    </tr>
                </table>

                <table class="salary-table">
                    <thead>
                        <tr>
                            <th>Earnings</th>
                            <th>Amount (₹)</th>
                            <th>Deductions</th>
                            <th>Amount (₹)</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td>Basic Salary</td>
                            <td>${payslipData.basicSalary}</td>
                            <td>EPF</td>
                            <td>${payslipData.epf}</td>
                        </tr>
                        <tr>
                            <td>HRA</td>
                            <td>${payslipData.hra}</td>
                            <td>Professional Tax (PT)</td>
                            <td>${payslipData.pt}</td>
                        </tr>
                        <tr>
                            <td>Conveyance</td>
                            <td>${payslipData.conveyance}</td>
                            <td>ESI</td>
                            <td>${payslipData.esi}</td>
                        </tr>
                        <tr>
                            <td>Medical Allowance</td>
                            <td>${payslipData.medicalAllowance}</td>
                            <td>TDS</td>
                            <td>${payslipData.tds}</td>
                        </tr>
                        <tr>
                            <td>Flexi Allowance</td>
                            <td>${payslipData.flexiAllowance}</td>
                            <td></td>
                            <td></td>
                        </tr>
                        <tr>
                            <th>Gross Earnings</th>
                            <th>${payslipData.grossEarnings}</th>
                            <th>Total Deductions</th>
                            <th>${payslipData.totalDeductions}</th>
                        </tr>
                    </tbody>
                </table>

                <div class="net-pay">
                    Net Payable: ₹${payslipData.netPayable}
                </div>

                <div class="footer">
                    <p>This is a computer generated document and requires no signature.</p>
                </div>
            </div>
        </body>
        </html>
        `;

        // 2. Convert to PDF using html-pdf-node
        const options = { format: 'A4' };
        const file = { content: html };
        
        console.log(`[PayslipEmailService] Generating PDF for ${empNo}...`);
        const pdfBuffer = await pdf.generatePdf(file, options);
        
        // 3. Send email with attachment
        const emailTemplate = {
            subject: `Your Payslip for ${monthName} ${payYear} - Global-ERP`,
            html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <h2>Payslip Available</h2>
                <p>Dear ${employeeName},</p>
                <p>Your payslip for <strong>${monthName} ${payYear}</strong> is attached to this email.</p>
                <br />
                <p>Best regards,</p>
                <p><strong>HR Department</strong><br/>Global-ERP</p>
            </div>
            `
        };

        const attachments = [
            {
                filename: `Payslip_${empNo}_${monthName}_${payYear}.pdf`,
                content: pdfBuffer,
            }
        ];

        console.log(`[PayslipEmailService] Sending email to ${email}...`);
        await sendEmail({
            to: email,
            department: "HR",
            ...emailTemplate,
            attachments,
        });
        
        console.log(`[PayslipEmailService] Successfully sent payslip email to ${email}`);
        return true;
    } catch (error) {
        console.error(`[PayslipEmailService] Failed to send payslip email to ${email}:`, error);
        return false;
    }
};

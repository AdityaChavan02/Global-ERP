import { OCEAN_CHARGE_HEADS, AIR_CHARGE_HEADS, PL_CHARGE_HEADS, WH_CHARGE_HEADS } from "./ExportChargeHeads";

export function printComparisonReport(inquiry: any, submissions: any[]): void {
    if (!inquiry || !submissions || submissions.length === 0) return;

    // Helper functions for charges logic
    const getChargesArray = (sub: any) => {
        if (!sub) return [];
        if (inquiry.formType === 'OCEAN_FREIGHT' || inquiry.formType === 'AIR_FREIGHT') return sub.sectionD?.charges || [];
        if (inquiry.formType === 'PACKING_LABELLING_WH_RFQ') {
            return [
                ...Object.values(sub.sectionF1?.charges || {}),
                ...Object.values(sub.sectionF2?.charges || {}),
                ...Object.values(sub.sectionF3?.charges || {})
            ];
        }
        return [];
    };

    let chargeHeads: string[] = [];
    if (inquiry.formType === 'OCEAN_FREIGHT') {
        chargeHeads = OCEAN_CHARGE_HEADS.map(h => h.name);
    } else if (inquiry.formType === 'AIR_FREIGHT') {
        chargeHeads = AIR_CHARGE_HEADS.map(h => h.name);
    } else if (inquiry.formType === 'PACKING_LABELLING_WH_RFQ') {
        chargeHeads = [
            ...PL_CHARGE_HEADS.map(h => h.name),
            ...WH_CHARGE_HEADS.map(h => h.name)
        ];
    } else {
        const allCharges = new Set<string>();
        submissions.forEach(sub => {
            const arr = getChargesArray(sub);
            Object.values(arr).forEach((ch: any) => {
                if (ch?.name) allCharges.add(ch.name);
            });
        });
        chargeHeads = Array.from(allCharges);
    }

    // Build rows data
    const chargeRows = chargeHeads.map((name, idx) => {
        const rowRates = submissions.map(sub => {
            const arr = getChargesArray(sub);
            let charge = Object.values(arr).find((ch: any) => ch?.name === name) as any;
            if (!charge && (inquiry.formType === 'OCEAN_FREIGHT' || inquiry.formType === 'AIR_FREIGHT')) {
                const sno = (idx + 1).toString();
                charge = (arr as any)[sno] || Object.values(arr).find((ch: any) => String(ch?.sno) === sno);
            } else if (!charge && inquiry.formType === 'PACKING_LABELLING_WH_RFQ') {
                if (idx < PL_CHARGE_HEADS.length) {
                    const sno = (idx + 1).toString();
                    charge = (sub?.sectionF1?.charges || {})[sno];
                } else {
                    const sno = (idx - PL_CHARGE_HEADS.length + 1).toString();
                    charge = (sub?.sectionF2?.charges || {})[sno];
                }
            }
            if (!charge) return null;
            return charge.rateInr ? parseFloat(charge.rateInr) : (charge.amount ? parseFloat(charge.amount) : null);
        });
        return { name, rates: rowRates };
    });

    const getSubmissionQuotedTotal = (sub: any): number | null => {
        let manualOceanAirTotal = 0;
        if (inquiry.formType === 'OCEAN_FREIGHT' || inquiry.formType === 'AIR_FREIGHT') {
             if (sub.sectionD?.charges) {
                 const charges = Array.isArray(sub.sectionD.charges) ? sub.sectionD.charges : Object.values(sub.sectionD.charges);
                 manualOceanAirTotal = charges.reduce((sum: number, ch: any) => {
                     const qty = parseFloat(ch?.qty || "0");
                     const rateInr = parseFloat(ch?.rateInr || "0");
                     if (!isNaN(qty) && !isNaN(rateInr)) return sum + (qty * rateInr);
                     return sum;
                 }, 0);
             }
        }
        
        const amountStr = sub.sectionD?.totalAmount || sub.sectionD?.charges?.total || sub.sectionF1?.total || sub.sectionF2?.total || sub.sectionE?.charges?.total;
        
        const parsed = amountStr ? parseFloat(amountStr.toString().replace(/,/g, '')) : NaN;
        
        const finalTotal = !isNaN(parsed) && parsed > 0 ? parsed : manualOceanAirTotal;
        return finalTotal > 0 ? finalTotal : null;
    };

    const totals = submissions.map(sub => getSubmissionQuotedTotal(sub));
    const validTotals = totals.filter(t => t !== null) as number[];
    const maxQuotedAmount = validTotals.length > 0 ? Math.max(...validTotals) : null;
    const minQuotedAmount = validTotals.length > 0 ? Math.min(...validTotals) : null;

    const getRateColorStyle = (rate: number | null, minRate: number | null, maxRate: number | null) => {
        if (rate === null || minRate === null || maxRate === null) return "color: #374151;";
        if (rate === minRate) return "color: #166534; font-weight: bold; background-color: #dcfce7;"; // Green
        if (rate === maxRate) return "color: #991b1b; font-weight: bold; background-color: #fee2e2;"; // Red
        return "color: #854d0e; font-weight: bold; background-color: #fef9c3;"; // Yellow
    };

    const html = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Vendor Comparison Report - ${inquiry.referenceNumber || 'N/A'}</title>
            <style>
                body {
                    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                    margin: 0;
                    padding: 20px;
                    color: #333;
                }
                .header {
                    text-align: center;
                    border-bottom: 2px solid #010073;
                    padding-bottom: 15px;
                    margin-bottom: 30px;
                }
                .header h1 {
                    color: #010073;
                    margin: 0 0 5px 0;
                }
                .info-grid {
                    display: grid;
                    grid-template-columns: repeat(2, 1fr);
                    gap: 15px;
                    margin-bottom: 30px;
                    background: #f8fafc;
                    padding: 15px;
                    border-radius: 8px;
                    border: 1px solid #e2e8f0;
                }
                .info-item {
                    margin: 0;
                }
                .info-item strong {
                    color: #475569;
                }
                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin-bottom: 20px;
                }
                th, td {
                    border: 1px solid #cbd5e1;
                    padding: 10px;
                    text-align: left;
                }
                th {
                    background-color: #010073;
                    color: white;
                    font-weight: 600;
                }
                .vendor-header {
                    background-color: #f1f5f9;
                    color: #0f172a;
                    font-weight: 600;
                    text-align: center;
                }
                .text-right {
                    text-align: right;
                }
                .charge-name {
                    font-weight: 600;
                    background-color: #f8fafc;
                }
                .legend {
                    display: flex;
                    gap: 20px;
                    margin-bottom: 15px;
                    font-size: 14px;
                }
                .legend-item {
                    display: flex;
                    align-items: center;
                    gap: 5px;
                }
                .color-box {
                    width: 15px;
                    height: 15px;
                    border-radius: 3px;
                }
                .bg-green { background-color: #dcfce7; border: 1px solid #86efac; }
                .bg-yellow { background-color: #fef9c3; border: 1px solid #fde047; }
                .bg-red { background-color: #fee2e2; border: 1px solid #fca5a5; }
                .footer {
                    margin-top: 50px;
                    text-align: center;
                    font-size: 12px;
                    color: #64748b;
                    border-top: 1px solid #e2e8f0;
                    padding-top: 10px;
                }
                @media print {
                    body { padding: 0; }
                    .header { border-bottom-color: #000; }
                    .header h1 { color: #000; }
                    th { background-color: #eee !important; color: #000 !important; -webkit-print-color-adjust: exact; }
                    .vendor-header, .charge-name { background-color: #f8f8f8 !important; -webkit-print-color-adjust: exact; }
                    .bg-green, .bg-yellow, .bg-red { -webkit-print-color-adjust: exact; }
                }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>Vendor Rate Comparison Report</h1>
                <p>Generated on ${new Date().toLocaleString("en-GB")}</p>
            </div>

            <div class="info-grid">
                <div class="info-item"><strong>Inquiry Ref No:</strong> ${inquiry.referenceNumber || 'N/A'}</div>
                <div class="info-item"><strong>Form Type:</strong> ${inquiry.formType?.replace(/_/g, ' ') || 'N/A'}</div>
                <div class="info-item"><strong>Commodity:</strong> ${inquiry.sectionB?.commodityDescription || 'N/A'}</div>
                <div class="info-item"><strong>Created Date:</strong> ${inquiry.createdAt ? new Date(inquiry.createdAt).toLocaleDateString("en-GB") : 'N/A'}</div>
            </div>

            <div class="legend">
                <div class="legend-item"><div class="color-box bg-green"></div> Lowest / Best Rate</div>
                <div class="legend-item"><div class="color-box bg-yellow"></div> Medium Rate</div>
                <div class="legend-item"><div class="color-box bg-red"></div> Highest Rate</div>
            </div>

            <table>
                <thead>
                    <tr>
                        <th>Particulars / Charges</th>
                        ${submissions.map((sub: any) => `
                            <th class="vendor-header">
                                ${sub.vendorEmail}<br>
                                <span style="font-size: 12px; font-weight: normal; color: #666;">
                                    ${sub.status} | Validity: ${sub.sectionF?.rateValidity || sub.sectionG?.rateValidity || sub.sectionE?.rateValidity || '-'}
                                </span>
                            </th>
                        `).join('')}
                    </tr>
                </thead>
                <tbody>
                    ${chargeRows.map((row: any) => {
                        const validRates = row.rates.filter((r: any) => r !== null) as number[];
                        const maxRate = validRates.length > 0 ? Math.max(...validRates) : null;
                        const minRate = validRates.length > 0 ? Math.min(...validRates) : null;

                        return `
                            <tr>
                                <td class="charge-name">${row.name}</td>
                                ${row.rates.map((rate: any) => `
                                    <td class="text-right" style="${getRateColorStyle(rate, minRate, maxRate)}">
                                        ${rate !== null ? '₹ ' + rate.toLocaleString() : '-'}
                                    </td>
                                `).join('')}
                            </tr>
                        `;
                    }).join('')}
                    
                    <tr>
                        <td class="charge-name" style="border-top: 2px solid #cbd5e1;"><strong>Total Quoted Amount</strong></td>
                        ${totals.map((total: any) => `
                            <td class="text-right" style="border-top: 2px solid #cbd5e1; ${getRateColorStyle(total, minQuotedAmount, maxQuotedAmount)}">
                                <strong>${total !== null ? '₹ ' + total.toLocaleString() : '-'}</strong>
                            </td>
                        `).join('')}
                    </tr>
                </tbody>
            </table>

            <div class="footer">
                <p>This is a system-generated report from Global-ERP.</p>
            </div>
        </body>
        </html>
    `;

    const win = window.open("", "_blank", "width=1200,height=800");
    if (!win) {
        alert("Pop-up blocked. Please allow pop-ups for this site and try again.");
        return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 800);
}

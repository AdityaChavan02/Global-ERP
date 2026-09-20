/**
 * ndaPdfGenerator.ts
 *
 * Generates the company's Non-Disclosure Agreement as a PDF
 * using the existing generatePdfFromHtml pipeline (jsPDF + html2canvas).
 */

import { COMPANY_INFO } from "../lib/docTemplates/companyInfo";

export function buildNdaHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap');
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Inter', Arial, sans-serif; background: #fff; color: #1a1a2e; }

  .page {
    width: 820px;
    min-height: 1160px;
    margin: 0 auto;
    padding: 48px 56px;
    background: #fff;
    position: relative;
  }

  .header {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-bottom: 8px;
    padding-bottom: 12px;
    border-bottom: 3px solid #010073;
  }
  .header img { height: 52px; }
  .header-text h1 { font-size: 13px; font-weight: 700; color: #010073; text-transform: uppercase; letter-spacing: 1.5px; }
  .header-text p { font-size: 10px; color: #666; margin-top: 2px; }

  .title {
    text-align: center;
    font-size: 16px;
    font-weight: 700;
    color: #010073;
    margin: 24px 0 6px;
    text-transform: uppercase;
    letter-spacing: 1px;
  }
  .subtitle {
    text-align: center;
    font-size: 10px;
    color: #888;
    margin-bottom: 20px;
    font-style: italic;
  }

  .content { font-size: 11px; line-height: 1.7; color: #222; text-align: justify; }
  .content p { margin-bottom: 10px; }

  .section-head {
    font-size: 11px;
    font-weight: 700;
    color: #010073;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    margin: 18px 0 8px;
    padding-bottom: 4px;
    border-bottom: 1.5px solid #e0e0e0;
  }

  .fill-blank {
    display: inline-block;
    min-width: 140px;
    border-bottom: 1.5px dotted #999;
    padding: 0 4px;
    color: #999;
    font-style: italic;
  }

  .sig-block {
    display: flex;
    justify-content: space-between;
    gap: 40px;
    margin-top: 36px;
    padding-top: 20px;
    border-top: 1.5px solid #e0e0e0;
  }
  .sig-col { flex: 1; }
  .sig-col p { font-size: 11px; margin-bottom: 10px; color: #333; }
  .sig-col .sig-line {
    border-bottom: 1.5px solid #333;
    height: 40px;
    margin-bottom: 6px;
  }
  .sig-col .sig-label { font-size: 9px; color: #888; text-transform: uppercase; letter-spacing: 0.5px; }

  .bold { font-weight: 700; }
  .indent { padding-left: 24px; }
  .indent2 { padding-left: 48px; }

  .footer {
    position: absolute;
    bottom: 20px;
    left: 56px;
    right: 56px;
    text-align: center;
    font-size: 8px;
    color: #aaa;
    border-top: 1px solid #eee;
    padding-top: 8px;
  }
</style>
</head>
<body>

<!-- Page 1 -->
<div class="page">
  <div class="header">
    <div class="header-text">
      <h1>${COMPANY_INFO.name}</h1>
      <p>${COMPANY_INFO.addressLines[0]}</p>
    </div>
  </div>

  <div class="title">Non-Disclosure Agreement</div>
  <div class="subtitle">(To be executed on stamp paper of appropriate value)</div>

  <div class="content">
    <p>This Non-Disclosure Agreement ("<span class="bold">the Agreement</span>") is executed on <span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span> 2026 at <span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>,</p>

    <p><span class="bold">By and Between</span></p>

    <p><span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>, a company incorporated under <span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>, having its registered office at <span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span> (hereinafter referred to as "<span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;</span>", which expression shall where the context so admits include its successors and permitted assigns) represented by its authorized representative <span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>, of the first part.</p>

    <p><span class="bold">And</span></p>

    <p><span class="bold">${COMPANY_INFO.name}</span>, a company incorporated under the Companies Act 1956, having its registered office at ${COMPANY_INFO.addressLines[0]} (hereinafter referred to "<span class="bold">${COMPANY_INFO.name}</span>", which expression shall where the context so admits include its successors and permitted assigns) represented by its authorized representative <span class="bold">[Authorized Representative Name]</span>, of the other part.</p>

    <p>... and shall hereinafter be collectively referred to as the "<span class="bold">Parties</span>" and individually, the "<span class="bold">Party</span>".</p>

    <div class="section-head">Whereas</div>

    <p><span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span> is engaged in the business of <span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></p>

    <p>${COMPANY_INFO.name} is engaged in the business of EPC (Engineering, Procurement and Construction) and design consultancy with expertise across Architecture, Structural Engineering, Mechanical, Electrical, HVAC, firefighting and Plumbing services.</p>

    <p><span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span> wishes to <span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span> (the "purpose") for which each of the Parties (Disclosing Party) anticipates and acknowledges that it or its affiliates will be disclosing Confidential Information (defined below) on the terms herein to the other Party or its affiliates ("Receiving Party").</p>

    <p>As and in consideration of the covenants herein and other valuable consideration, the receipt and sufficiency of which is hereby acknowledged, the parties hereby agree as follows:</p>

    <div class="section-head">Preliminary Article - Representations</div>

    <p>Where under the present Agreement, for the Purpose, one or several Affiliates Company of one Party or the other, disclose(s) Confidential Information, as per defined in the Article 2 below, the Parties term shall be deemed to represent the Party and its disclosing Affiliates Company, therefore such Confidential Information shall be governed under the terms and conditions contained in the present Agreement.</p>

    <div class="section-head">Confidential Information</div>

    <p>"<span class="bold">Confidential Information</span>" means any and all technical and non-technical information provided by the Disclosing Party to the Receiving Party, including but not limited to (a) patent and patent applications, (b) trade secrets, and (c) proprietary information, ideas, techniques, sketches, drawings, work of authorship, models, inventions, know-how, processes, apparatuses, equipment, algorithms, software programs, software source documents and formulae related to the current, future and proposed services of the Consultant, and including, without limitation, information concerning research, experimental work, developments, design details and specifications, engineering, financial information, procurement requirements, purchasing, customer lists, investors, employees, business and contractual relationships (actual or prospective), business forecasts, sales and merchandising, marketing plans and information that is not readily available to the public shall be considered as Confidential Information.</p>
  </div>

  <div class="footer">${COMPANY_INFO.name} - Confidential - Page 1 of 3</div>
</div>

<!-- Page 2 -->
<div class="page">
  <div class="content">
    <div class="section-head">Confidentiality Obligation</div>

    <p>If the Confidential Information is embodied in tangible material (including without limitation, software, hardware, drawings, graphs, charts, disks, tapes prototypes and samples), it shall be labeled as "Confidential" or bear a similar legend. If the Confidential Information is disclosed orally or visually, it shall be identified as such at the time of disclosure.</p>

    <p>The Receiving party shall at all times and notwithstanding any termination or expiration of this Agreement hold in strict confidence and not disclosed to any third party Confidential Information of the Disclosing Party, except as approved in writing by the Disclosing Party, and will use the Confidential Information for no purpose other than evaluation or pursuing a business opportunity with the Disclosing Party.</p>

    <p>The Receiving Party shall only permit access to Confidential Information to those of its employees or authorized representatives having a need to know and who have signed confidentiality arrangement or are otherwise bound by confidentiality obligations at least equivalent to those contained herein.</p>

    <p>The Receiving Party shall safeguard all Confidential Information received by it using a reasonable degree of care, but not less than that degree of care used by it in safeguarding its own information of like nature which it regards as confidential.</p>

    <div class="section-head">Exceptions to Confidentiality</div>

    <p>The obligations of confidentiality and restriction on use as set forth in this Agreement shall not apply to any Confidential Information that the Receiving Party proves:</p>

    <div class="indent">
      <p>(a) was already obtained in good faith by the receiving Party prior to disclosure hereof;</p>
      <p>(b) was already in the public domain or became so through no fault of the receiving Party;</p>
      <p>(c) was lawfully acquired by the receiving Party from a third party having the right to convey the Confidential Information without any existing confidentiality obligation;</p>
      <p>(d) is independently developed by the receiving Party without the benefit of data received from the disclosing Party;</p>
      <p>(e) is approved for release by prior written authorization by the owner of the Confidential Information;</p>
      <p>(f) is obliged to be produced under applicable law or regulation including any order of a court jurisdiction.</p>
    </div>

    <div class="section-head">Rights in Confidential Information</div>

    <p>Nothing contained in this Agreement shall be deemed, construed to grant to the Receiving Party, by implication or otherwise, any license under any patent, copyright, trademark, trade secret, mask work or other intellectual property right, or any ownership right in any Confidential Information.</p>

    <div class="section-head">Return of Confidential Information</div>

    <p>Upon written demand of the Disclosing Party, the Receiving Party shall immediately return to the Disclosing Party or destroy all documents in the Receiving Party's possession to the extent containing or embodying Confidential Information. The Receiving Party may retain copies solely in order to comply with law, regulation or archival purposes; provided that any Confidential Information so retained will continue to be subject to the terms of this Agreement.</p>

    <div class="section-head">No Representations or Warranties</div>

    <p>Except as may be set out in definitive agreements, Disclosing Party makes no representation or warranty, including as to accuracy or completeness, regarding Confidential Information disclosed to the Receiving Party. Neither Disclosing Party, nor any of its officers, directors, employees, agents, advisors, legal counsel or other representatives shall be subject to any liability resulting from the use of its Confidential Information by the Receiving Party.</p>

    <div class="section-head">Remedy</div>

    <p>The Parties recognize and acknowledge that Confidential Information is of a special, unique and extraordinary character and that unauthorized disclosure, misappropriation or unauthorized use of such Confidential Information shall cause irreparable injury to the Disclosing Party. The Receiving Party expressly agrees, that in the event of any unauthorized disclosure, the Disclosing Party shall be entitled to injunctive relief and any other rights and remedies available under laws of India.</p>
  </div>

  <div class="footer">${COMPANY_INFO.name} - Confidential - Page 2 of 3</div>
</div>

<!-- Page 3 -->
<div class="page">
  <div class="content">
    <div class="section-head">Dispute Resolution</div>

    <p>This Agreement shall be construed in accordance with and governed by the laws of India. Any dispute arising out of or in connection with this Agreement shall initially be resolved by amicable negotiations among senior executives of the Parties and, if not resolved within 30 (thirty) days, shall be finally settled under the Arbitration and Conciliation Act (1996) and subsequent amendments. The venue and place of the arbitration proceedings shall be mutually decided by the Parties within India.</p>

    <div class="section-head">Term</div>

    <p>This Agreement shall be effective for a period of <span class="bold">2 years</span> commencing on the Effective Date or till the execution of a definitive agreement, whichever is earlier, provided that either Party may terminate this Agreement at any time by providing 30 days written notice to the other Party.</p>

    <div class="section-head">Notices</div>

    <p>Notices given under this Agreement shall be in writing and delivered by first class, certified mail to each signatory at the address set forth below unless changed by written notice.</p>
    <p>Notices to ${COMPANY_INFO.name} shall be sent to: ${COMPANY_INFO.addressLines[0]}.</p>
    <p>Notices to <span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span> shall be sent to: <span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></p>

    <div class="section-head">Waivers</div>

    <p>No amendment, modification, or discharge of this Agreement, and no waiver hereunder, shall be valid or binding unless set forth in writing and signed by the Party against whom enforcement is sought.</p>

    <div class="section-head">No Obligation</div>

    <p>The Disclosing Party will not be under any obligation to negotiate or enter into an agreement with the Receiving Party as a consequence of this Agreement. The Disclosing Party reserves the right, in its sole discretion, to terminate discussions with the Receiving Party at any time.</p>

    <div class="section-head">General Provisions</div>

    <p>This Agreement shall apply to Confidential Information which may have been communicated by one Party to the other prior to the date of signature of this Agreement provided that it was communicated for the Purpose. This Agreement cancels and replaces any prior drafts, agreements, undertakings, negotiations whether oral or written between the Parties related to Confidential Information and shall constitute the entire agreement between the Parties relating to such Confidential Information.</p>

    <p>This Agreement shall be binding upon the Parties hereto and their respective successors, assigns, subsidiaries and Affiliates. This Agreement shall not be construed as a partnership, joint venture or other such arrangement. The governing law of this Agreement shall be Indian law.</p>

    <!-- Signature Block -->
    <div class="sig-block">
      <div class="sig-col">
        <p class="bold">For <span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></p>
        <p>Name: <span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></p>
        <p>Title: <span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></p>
        <p style="margin-top:8px;"><span class="sig-label">Signature</span></p>
        <div class="sig-line"></div>
      </div>
      <div class="sig-col">
        <p class="bold">For ${COMPANY_INFO.name}</p>
        <p>Name: <span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></p>
        <p>Title: <span class="fill-blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></p>
        <p style="margin-top:8px;"><span class="sig-label">Signature</span></p>
        <div class="sig-line"></div>
      </div>
    </div>
  </div>

  <div class="footer">${COMPANY_INFO.name} - Confidential - Page 3 of 3</div>
</div>

</body>
</html>`;
}

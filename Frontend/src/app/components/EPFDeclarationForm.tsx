import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { SharedLogo } from './SharedLogo';
import { FormSubmitHeader } from './FormSubmitHeader';
import { getEPFSubmission } from '../services/formSubmissionApi';
import { useFormNavigation } from '../hooks/useFormNavigation';
import './EPFDeclarationForm.css';

interface FormData {
  memberName: string;
  relationship: 'father' | 'spouse' | '';
  relationName: string;
  dob: { day: string; month: string; year: string };
  gender: 'male' | 'female' | 'transgender' | '';
  maritalStatus: 'married' | 'unmarried' | 'widow' | 'divorce' | '';
  email: string;
  mobile: string;
  prevEPF: 'yes' | 'no' | '';
  prevEPS: 'yes' | 'no' | '';
  uan: string;
  prevPFAccount: {
    ap: string;
    hyd: string;
    estCode: string;
    extn: string;
    pfNo: string;
  };
  exitDate: string;
  certificateNo: string;
  ppoNo: string;
  intlWorker: 'yes' | 'no' | '';
  countryOrigin: string;
  passportNo: string;
  passportValidFrom: string;
  passportValidTo: string;
  bankAccount: string;
  aadhar: string;
  pan: string;
  memberDate: string;
  memberPlace: string;
  employerName: string;
  joinDate: string;
  pfNumber: string;
  allocatedUAN: string;
  kycStatus: 'notUploaded' | 'uploadedNotApproved' | 'uploadedApproved' | '';
  transferStatus: 'approved' | 'physical' | '';
  empCode: string;
  company: string;
}

const EPFDeclarationForm: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  useFormNavigation(containerRef);
  const [searchParams] = useSearchParams();
  const candidateId = searchParams.get("candidateId");
  const autoPrint = searchParams.get("autoPrint") === "true";
  const hasPrinted = useRef(false);
  const [dataLoaded, setDataLoaded] = useState(false);

  const [formData, setFormData] = useState<FormData>({
    memberName: '',
    relationship: '',
    relationName: '',
    dob: { day: '', month: '', year: '' },
    gender: '',
    maritalStatus: '',
    email: '',
    mobile: '',
    prevEPF: '',
    prevEPS: '',
    uan: '',
    prevPFAccount: { ap: '', hyd: '', estCode: '', extn: '', pfNo: '' },
    exitDate: '',
    certificateNo: '',
    ppoNo: '',
    intlWorker: '',
    countryOrigin: '',
    passportNo: '',
    passportValidFrom: '',
    passportValidTo: '',
    bankAccount: '',
    aadhar: '',
    pan: '',
    memberDate: '',
    memberPlace: '',
    employerName: '',
    joinDate: '',
    pfNumber: '',
    allocatedUAN: '',
    kycStatus: '',
    transferStatus: '',
    empCode: '',
    company: '',
  });

  useEffect(() => {
    if (candidateId) {
      getEPFSubmission(candidateId).then(res => {
        if (res.success && res.data && res.data.formData) {
          setFormData(res.data.formData);
        }
      }).catch(() => console.log("No existing EPF form found"))
        .finally(() => setDataLoaded(true));
      return;
    }
    setDataLoaded(true);
  }, [candidateId]);

  useEffect(() => {
    if (!autoPrint || !dataLoaded || hasPrinted.current) return;
    hasPrinted.current = true;
    setTimeout(() => window.print(), 500);
  }, [autoPrint, candidateId, dataLoaded]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleNestedChange = (
    category: string,
    field: string,
    value: string
  ) => {
    setFormData((prev) => ({
      ...prev,
      [category]: {
        ...(prev[category as keyof FormData] as any),
        [field]: value,
      },
    }));
  };

  const handleRadioChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: keyof FormData
  ) => {
    setFormData((prev) => ({
      ...prev,
      [field]: e.target.value,
    }));
  };

  const handleCheckboxChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: keyof FormData
  ) => {
    if (e.target.checked) {
      setFormData((prev) => ({
        ...prev,
        [field]: e.target.value,
      }));
    }
  };

  return (
    <div ref={containerRef} className="flex flex-col items-center min-h-screen bg-muted">
      <FormSubmitHeader
        formTitle="EPF New Form No. 11"
        storageKeyPrefix="epf_submission_"
        formType="epf"
        candidateName={formData.memberName || "Candidate"}
        candidateEmail={formData.email || ""}
        pdfPageSelector=".page"
        getCurrentData={() => formData}
      />
      <div className="page" style={{ marginTop: candidateId ? '20px' : '0px' }}>
        {/* TOP HEADER */}
        <div className="top-header">
          {/* LEFT: logo + org */}
          <div className="top-left">
            <SharedLogo />
            <div className="org-text">
              <div className="org-name">EMPLOYEES PROVIDENT FUND ORGANIZATION</div>
              <div className="org-sub">
                Employees provident funds scheme, 1952 (paragraph 34 &amp; 57)
                &amp;
                <br />
                Employees pension scheme 1995 (paragraph 24)
              </div>
            </div>
          </div>

          {/* RIGHT: title + fields */}
          <div className="top-right">
            <div className="form-title-block">
              <div className="ftitle">New Form No.11- Declaration Form</div>
              <div className="fsubtitle">
                (To be retained by the employer for future reference)
              </div>
            </div>
            <div className="meta-row">
              <label>Emp Code : </label>
              <input
                className="underline-field"
                type="text"
                name="empCode"
                value={formData.empCode}
                onChange={handleInputChange}
              />
            </div>
            <div className="meta-row">
              <label>Company : </label>
              <input
                className="underline-field"
                type="text"
                name="company"
                value={formData.company}
                onChange={handleInputChange}
              />
            </div>
          </div>
        </div>

        {/* DECLARATION BANNER */}
        <div className="decl-banner">
          (Declaration by a person taking up employment in any establishment on
          which EPF Scheme, 1952 end /of EPS1995 is applicable)
        </div>

        {/* MAIN TABLE */}
        <table className="main">
          <tbody>
            {/* Row 1 */}
            <tr>
              <td className="c-num">1</td>
              <td className="c-label">Name of &nbsp;the &nbsp;member</td>
              <td className="c-input">
                <input
                  className="line-input"
                  type="text"
                  name="memberName"
                  value={formData.memberName}
                  onChange={handleInputChange}
                />
              </td>
            </tr>

            {/* Row 2 */}
            <tr>
              <td className="c-num">2</td>
              <td className="c-label">
                Father's Name &nbsp;( &nbsp;) &nbsp;Spouse's Name &nbsp;(
                &nbsp;)
                <br />
                <span style={{ fontSize: '9.5px' }}>
                  (Please Tick Whichever Is Applicable)
                </span>
              </td>
              <td className="c-input">
                <div className="radio-row" style={{ marginBottom: '4px' }}>
                  <label>
                    <input
                      type="radio"
                      name="relationship"
                      value="father"
                      checked={formData.relationship === 'father'}
                      onChange={(e) => handleRadioChange(e, 'relationship')}
                    />
                    Father's Name
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="relationship"
                      value="spouse"
                      checked={formData.relationship === 'spouse'}
                      onChange={(e) => handleRadioChange(e, 'relationship')}
                    />
                    Spouse's Name
                  </label>
                </div>
                <input
                  className="line-input"
                  type="text"
                  name="relationName"
                  value={formData.relationName}
                  onChange={handleInputChange}
                />
              </td>
            </tr>

            {/* Row 3 */}
            <tr>
              <td className="c-num">3</td>
              <td className="c-label">Date of Birth (DD/MM/YYYY)</td>
              <td className="c-input">
                <div style={{ display: 'flex', gap: '4px' }}>
                  <input
                    className="line-input"
                    type="text"
                    style={{ maxWidth: '40px' }}
                    maxLength={2}
                    placeholder="DD"
                    value={formData.dob.day}
                    onChange={(e) =>
                      handleNestedChange('dob', 'day', e.target.value)
                    }
                  />
                  <input
                    className="line-input"
                    type="text"
                    style={{ maxWidth: '40px' }}
                    maxLength={2}
                    placeholder="MM"
                    value={formData.dob.month}
                    onChange={(e) =>
                      handleNestedChange('dob', 'month', e.target.value)
                    }
                  />
                  <input
                    className="line-input"
                    type="text"
                    style={{ maxWidth: '60px' }}
                    maxLength={4}
                    placeholder="YYYY"
                    value={formData.dob.year}
                    onChange={(e) =>
                      handleNestedChange('dob', 'year', e.target.value)
                    }
                  />
                </div>
              </td>
            </tr>

            {/* Row 4 */}
            <tr>
              <td className="c-num">4</td>
              <td className="c-label">
                Gender: &nbsp;( &nbsp;male &nbsp;/ &nbsp;Female &nbsp;/Transgender
                &nbsp;)
              </td>
              <td className="c-input">
                <div className="radio-row">
                  <label>
                    <input
                      type="radio"
                      name="gender"
                      value="male"
                      checked={formData.gender === 'male'}
                      onChange={(e) => handleRadioChange(e, 'gender')}
                    />
                    Male
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="gender"
                      value="female"
                      checked={formData.gender === 'female'}
                      onChange={(e) => handleRadioChange(e, 'gender')}
                    />
                    Female
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="gender"
                      value="transgender"
                      checked={formData.gender === 'transgender'}
                      onChange={(e) => handleRadioChange(e, 'gender')}
                    />
                    Transgender
                  </label>
                </div>
              </td>
            </tr>

            {/* Row 5 */}
            <tr>
              <td className="c-num">5</td>
              <td className="c-label">
                Marital Status (married /Unmarried /widow/divorce)
              </td>
              <td className="c-input">
                <div className="radio-row">
                  <label>
                    <input
                      type="radio"
                      name="maritalStatus"
                      value="married"
                      checked={formData.maritalStatus === 'married'}
                      onChange={(e) => handleRadioChange(e, 'maritalStatus')}
                    />
                    Married
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="maritalStatus"
                      value="unmarried"
                      checked={formData.maritalStatus === 'unmarried'}
                      onChange={(e) => handleRadioChange(e, 'maritalStatus')}
                    />
                    Unmarried
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="maritalStatus"
                      value="widow"
                      checked={formData.maritalStatus === 'widow'}
                      onChange={(e) => handleRadioChange(e, 'maritalStatus')}
                    />
                    Widow
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="maritalStatus"
                      value="divorce"
                      checked={formData.maritalStatus === 'divorce'}
                      onChange={(e) => handleRadioChange(e, 'maritalStatus')}
                    />
                    Divorce
                  </label>
                </div>
              </td>
            </tr>

            {/* Row 6 */}
            <tr>
              <td className="c-num">6</td>
              <td className="c-label">
                (a)Email ID:
                <br />
                <br />
                (b)Mobile No:
              </td>
              <td className="c-input">
                <input
                  className="line-input"
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  style={{ marginBottom: '8px' }}
                />
                <input
                  className="line-input"
                  type="tel"
                  name="mobile"
                  value={formData.mobile}
                  onChange={handleInputChange}
                />
              </td>
            </tr>

            {/* Row 7* - label left, Yes/No right */}
            <tr>
              <td className="c-num">7*</td>
              <td colSpan={2} style={{ border: '1px solid #000', padding: '3px 5px' }}>
                <div className="yn-row-cell">
                  <span className="yl">
                    Whether earlier a member of Employees 'provident Fund Scheme
                    1952
                  </span>
                  <div className="yr">
                    <label>
                      <input
                        type="radio"
                        name="prevEPF"
                        value="yes"
                        checked={formData.prevEPF === 'yes'}
                        onChange={(e) => handleRadioChange(e, 'prevEPF')}
                      />
                      Yes &nbsp;□
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="prevEPF"
                        value="no"
                        checked={formData.prevEPF === 'no'}
                        onChange={(e) => handleRadioChange(e, 'prevEPF')}
                      />
                      No &nbsp;□
                    </label>
                  </div>
                </div>
              </td>
            </tr>

            {/* Row 8* */}
            <tr>
              <td className="c-num">8*</td>
              <td colSpan={2} style={{ border: '1px solid #000', padding: '3px 5px' }}>
                <div className="yn-row-cell">
                  <span className="yl">
                    Whether earlier a member of Employees 'Pension Scheme ,1995
                  </span>
                  <div className="yr">
                    <label>
                      <input
                        type="radio"
                        name="prevEPS"
                        value="yes"
                        checked={formData.prevEPS === 'yes'}
                        onChange={(e) => handleRadioChange(e, 'prevEPS')}
                      />
                      Yes &nbsp;□
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="prevEPS"
                        value="no"
                        checked={formData.prevEPS === 'no'}
                        onChange={(e) => handleRadioChange(e, 'prevEPS')}
                      />
                      No &nbsp;□
                    </label>
                  </div>
                </div>
              </td>
            </tr>

            {/* Mandatory banner */}
            <tr className="mand-hdr">
              <td colSpan={3}>
                If response to any or both of (7) &amp; (8) above is yes. MANDATORY
                FILL UP THE (COLUMN 9)
              </td>
            </tr>

            {/* 9a UAN */}
            <tr>
              <td className="c-num" rowSpan={5}>
                9
              </td>
              <td colSpan={2} style={{ border: '1px solid #000', padding: '3px 5px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ minWidth: '8px', fontWeight: 'bold' }}>a)</span>
                  <span style={{ minWidth: '200px' }}>
                    Universal Account Number(UAN)
                  </span>
                  <input
                    className="line-input"
                    type="text"
                    name="uan"
                    value={formData.uan}
                    onChange={handleInputChange}
                    style={{ flex: 1 }}
                  />
                </div>
              </td>
            </tr>

            {/* 9b PF */}
            <tr>
              <td colSpan={2} style={{ border: '1px solid #000', padding: '3px 5px' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-end',
                    gap: '6px',
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontWeight: 'bold' }}>b)</span>
                  <span>Previous PF a/c No</span>
                  <div className="pf-segs">
                    <div className="pf-seg">
                      <span>AP</span>
                      <input
                        className="pf-box"
                        type="text"
                        value={formData.prevPFAccount.ap}
                        onChange={(e) =>
                          handleNestedChange('prevPFAccount', 'ap', e.target.value)
                        }
                      />
                    </div>
                    <div className="pf-seg">
                      <span>HYD</span>
                      <input
                        className="pf-box"
                        type="text"
                        value={formData.prevPFAccount.hyd}
                        onChange={(e) =>
                          handleNestedChange('prevPFAccount', 'hyd', e.target.value)
                        }
                      />
                    </div>
                    <div className="pf-seg">
                      <span>EST.CODE</span>
                      <input
                        className="pf-box"
                        type="text"
                        value={formData.prevPFAccount.estCode}
                        onChange={(e) =>
                          handleNestedChange(
                            'prevPFAccount',
                            'estCode',
                            e.target.value
                          )
                        }
                      />
                    </div>
                    <div className="pf-seg">
                      <span>EXTN</span>
                      <input
                        className="pf-box"
                        type="text"
                        value={formData.prevPFAccount.extn}
                        onChange={(e) =>
                          handleNestedChange('prevPFAccount', 'extn', e.target.value)
                        }
                      />
                    </div>
                    <div className="pf-seg">
                      <span>PF NO.</span>
                      <input
                        className="pf-box"
                        type="text"
                        value={formData.prevPFAccount.pfNo}
                        onChange={(e) =>
                          handleNestedChange('prevPFAccount', 'pfNo', e.target.value)
                        }
                      />
                    </div>
                  </div>
                </div>
              </td>
            </tr>

            {/* 9c */}
            <tr>
              <td colSpan={2} style={{ border: '1px solid #000', padding: '3px 5px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontWeight: 'bold' }}>c)</span>
                  <span style={{ minWidth: '240px' }}>
                    Date of exit from previous employment &nbsp;(DD/MM/YYY)
                  </span>
                  <input
                    className="line-input"
                    type="text"
                    name="exitDate"
                    value={formData.exitDate}
                    onChange={handleInputChange}
                    style={{ flex: 1 }}
                  />
                </div>
              </td>
            </tr>

            {/* 9d */}
            <tr>
              <td colSpan={2} style={{ border: '1px solid #000', padding: '3px 5px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontWeight: 'bold' }}>d)</span>
                  <span style={{ minWidth: '240px' }}>
                    Scheme &nbsp;Certificate No (if Issued )
                  </span>
                  <input
                    className="line-input"
                    type="text"
                    name="certificateNo"
                    value={formData.certificateNo}
                    onChange={handleInputChange}
                    style={{ flex: 1 }}
                  />
                </div>
              </td>
            </tr>

            {/* 9e */}
            <tr>
              <td colSpan={2} style={{ border: '1px solid #000', padding: '3px 5px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontWeight: 'bold' }}>e)</span>
                  <span style={{ minWidth: '240px' }}>
                    Pension Payment Order (PPO)No (if Issued)
                  </span>
                  <input
                    className="line-input"
                    type="text"
                    name="ppoNo"
                    value={formData.ppoNo}
                    onChange={handleInputChange}
                    style={{ flex: 1 }}
                  />
                </div>
              </td>
            </tr>

            {/* 10a International Worker */}
            <tr>
              <td className="c-num" rowSpan={4}>
                10
              </td>
              <td colSpan={2} style={{ border: '1px solid #000', padding: '3px 5px' }}>
                <div className="yn-row-cell">
                  <span className="yl">
                    <span style={{ fontWeight: 'bold' }}>a)</span> &nbsp;International
                    Worker:
                  </span>
                  <div className="yr">
                    <label>
                      <input
                        type="radio"
                        name="intlWorker"
                        value="yes"
                        checked={formData.intlWorker === 'yes'}
                        onChange={(e) => handleRadioChange(e, 'intlWorker')}
                      />
                      Yes &nbsp;□
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="intlWorker"
                        value="no"
                        checked={formData.intlWorker === 'no'}
                        onChange={(e) => handleRadioChange(e, 'intlWorker')}
                      />
                      No &nbsp;□
                    </label>
                  </div>
                </div>
              </td>
            </tr>

            {/* 10b */}
            <tr>
              <td colSpan={2} style={{ border: '1px solid #000', padding: '3px 5px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontWeight: 'bold' }}>b)</span>
                  <span style={{ minWidth: '240px' }}>
                    If Yes , State Country Of Origin (India /Name &nbsp;of &nbsp;Other
                    Country)
                  </span>
                  <input
                    className="line-input"
                    type="text"
                    name="countryOrigin"
                    value={formData.countryOrigin}
                    onChange={handleInputChange}
                    style={{ flex: 1 }}
                  />
                </div>
              </td>
            </tr>

            {/* 10c */}
            <tr>
              <td colSpan={2} style={{ border: '1px solid #000', padding: '3px 5px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontWeight: 'bold' }}>c)</span>
                  <span style={{ minWidth: '240px' }}>Passport No</span>
                  <input
                    className="line-input"
                    type="text"
                    name="passportNo"
                    value={formData.passportNo}
                    onChange={handleInputChange}
                    style={{ flex: 1 }}
                  />
                </div>
              </td>
            </tr>

            {/* 10d */}
            <tr>
              <td colSpan={2} style={{ border: '1px solid #000', padding: '3px 5px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontWeight: 'bold' }}>d)</span>
                  <span>Validity Of Passport (DD/MM/YYY) &nbsp;to(DD/MM/YYY)</span>
                  <input
                    className="line-input"
                    type="text"
                    name="passportValidFrom"
                    value={formData.passportValidFrom}
                    onChange={handleInputChange}
                    style={{ maxWidth: '90px' }}
                  />
                  <span>to</span>
                  <input
                    className="line-input"
                    type="text"
                    name="passportValidTo"
                    value={formData.passportValidTo}
                    onChange={handleInputChange}
                    style={{ maxWidth: '90px' }}
                  />
                </div>
              </td>
            </tr>

            {/* KYC Header */}
            <tr className="kyc-hdr">
              <td colSpan={3}>
                KYC Details: (attach Self attested copies of following KYCs) **
              </td>
            </tr>

            {/* 11a */}
            <tr>
              <td className="c-num" rowSpan={3}>
                11
              </td>
              <td colSpan={2} style={{ border: '1px solid #000', padding: '3px 5px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontWeight: 'bold' }}>a)</span>
                  <span style={{ minWidth: '200px' }}>
                    Bank Account No &amp;IFS code
                  </span>
                  <input
                    className="line-input"
                    type="text"
                    name="bankAccount"
                    value={formData.bankAccount}
                    onChange={handleInputChange}
                    style={{ flex: 1 }}
                  />
                </div>
              </td>
            </tr>

            {/* 11b */}
            <tr>
              <td colSpan={2} style={{ border: '1px solid #000', padding: '3px 5px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontWeight: 'bold' }}>b)</span>
                  <span style={{ minWidth: '200px' }}>AADHAR Number (12 Digit)</span>
                  <input
                    className="line-input"
                    type="text"
                    name="aadhar"
                    value={formData.aadhar}
                    onChange={handleInputChange}
                    maxLength={12}
                    style={{ flex: 1 }}
                  />
                </div>
              </td>
            </tr>

            {/* 11c */}
            <tr>
              <td colSpan={2} style={{ border: '1px solid #000', padding: '3px 5px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontWeight: 'bold' }}>c)</span>
                  <span style={{ minWidth: '200px' }}>
                    Permanent Account Number (PAN),If available
                  </span>
                  <input
                    className="line-input"
                    type="text"
                    name="pan"
                    value={formData.pan}
                    onChange={handleInputChange}
                    maxLength={10}
                    style={{ flex: 1 }}
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* UNDERTAKING */}
        <div className="undertaking">
          <div className="u-title">UNDERTAKING</div>
          <ol>
            <li>
              Certified that &nbsp;the Particulars &nbsp;are true to the best of
              my Knowledge
            </li>
            <li>
              I authorize EPFO to use my Aadhar for verification / e KYC purpose
              for service delivery
            </li>
            <li>
              Kindly transfer the funds &nbsp;and service details, if applicable
              if applicable, from the previous PF account as declared above to the
              present P.F Account(The Transfer Would be possible only if the
              identified KYC details approved by previous employer has been
              verified by present employer
            </li>
            <li>
              In case of changes In above details the same Will be intimate to
              employer at the earliest
            </li>
          </ol>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '5px' }}>
            <div
              className="sign-field"
              style={{
                display: 'inline-flex',
                gap: '4px',
                alignItems: 'center',
              }}
            >
              <span>Date:</span>
              <input
                className="sf-input"
                type="text"
                name="memberDate"
                value={formData.memberDate}
                onChange={handleInputChange}
                style={{ width: '130px' }}
              />
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                marginTop: '4px',
              }}
            >
              <div
                className="sign-field"
                style={{
                  display: 'inline-flex',
                  gap: '4px',
                  alignItems: 'center',
                }}
              >
                <span>Place</span>
                <input
                  className="sf-input"
                  type="text"
                  name="memberPlace"
                  value={formData.memberPlace}
                  onChange={handleInputChange}
                  style={{ width: '150px' }}
                />
              </div>
              <span className="sig-label">Signature of Member</span>
            </div>
          </div>
        </div>

        {/* EMPLOYER DECLARATION */}
        <div className="employer">
          <div className="e-title">DECLARATION BY PRESENT EMPLOYER</div>

          {/* A */}
          <div className="emp-line">
            <span>A)&nbsp; The member Mr./Ms./Mrs</span>
            <input
              className="ef"
              type="text"
              name="employerName"
              value={formData.employerName}
              onChange={handleInputChange}
              style={{ minWidth: '120px' }}
            />
            <span>has joined on</span>
            <input
              className="ef"
              type="text"
              name="joinDate"
              value={formData.joinDate}
              onChange={handleInputChange}
              style={{ minWidth: '80px' }}
            />
            <span>and has been allotted PF Number</span>
            <input
              className="ef"
              type="text"
              name="pfNumber"
              value={formData.pfNumber}
              onChange={handleInputChange}
              style={{ minWidth: '130px', flex: 1 }}
            />
          </div>

          {/* B */}
          <div className="sub-head">
            B) &nbsp;In case person was earlier not a member of EPF Scheme
            ,1952 and EPS,1995
          </div>
          <div className="emp-line" style={{ marginLeft: '10px' }}>
            <span>
              (<span style={{ fontWeight: 'bold' }}>Post allotment of UAN</span> )
              The UAN Allotted for the member is
            </span>
            <input
              className="ef"
              type="text"
              name="allocatedUAN"
              value={formData.allocatedUAN}
              onChange={handleInputChange}
              style={{ minWidth: '100px' }}
            />
          </div>
          <div
            style={{
              fontSize: '10.5px',
              fontWeight: 'bold',
              marginLeft: '4px',
              marginBottom: '2px',
            }}
          >
            • &nbsp;Please tick the Appropriate Option:
          </div>
          <div
            style={{
              fontSize: '10.5px',
              marginLeft: '8px',
              marginBottom: '3px',
            }}
          >
            • &nbsp;The KYC &nbsp;details of the above member in the UAN database
          </div>
          <div className="check-list">
            <label>
              <input
                type="checkbox"
                value="notUploaded"
                checked={formData.kycStatus === 'notUploaded'}
                onChange={(e) => handleCheckboxChange(e, 'kycStatus')}
              />
              Have not been uploaded
            </label>
            <label>
              <input
                type="checkbox"
                value="uploadedNotApproved"
                checked={formData.kycStatus === 'uploadedNotApproved'}
                onChange={(e) => handleCheckboxChange(e, 'kycStatus')}
              />
              Have been uploaded but not approved
            </label>
            <label>
              <input
                type="checkbox"
                value="uploadedApproved"
                checked={formData.kycStatus === 'uploadedApproved'}
                onChange={(e) => handleCheckboxChange(e, 'kycStatus')}
              />
              Have been uploaded and approved with DSC
            </label>
          </div>

          {/* C */}
          <div className="sub-head">
            C) &nbsp;In case the person was earlier a member of EPF Scheme ,1952
            and EPS, 1995:
          </div>
          <div style={{ fontSize: '10.5px', marginLeft: '4px', marginBottom: '2px' }}>
            • &nbsp;The above PF account number /UAN &nbsp;of the member as
            mentioned in (a) above has been tagged with his /her UAN/previous
            member ID as declared by member
          </div>
          <div
            style={{
              fontSize: '10.5px',
              fontWeight: 'bold',
              marginLeft: '4px',
              marginBottom: '3px',
            }}
          >
            • &nbsp;Please Tick the Appropriate Option
          </div>
          <div className="check-list">
            <label>
              <input
                type="checkbox"
                value="approved"
                checked={formData.transferStatus === 'approved'}
                onChange={(e) => handleCheckboxChange(e, 'transferStatus')}
              />
              The KYC details of the above member in the UAN database have been
              approved with digital signature Certificate and transfer request has
              been generated on portal.
            </label>
            <label>
              <input
                type="checkbox"
                value="physical"
                checked={formData.transferStatus === 'physical'}
                onChange={(e) => handleCheckboxChange(e, 'transferStatus')}
              />
              As the DSC of establishment are not registered With EPFO the member
              has been informed to file physical claim (Form13) for transfer of
              funds from his previous establishment.
            </label>
          </div>

          {/* Employer Sign */}
          <div className="emp-sign-row">
            <div
              className="sign-field"
              style={{
                display: 'inline-flex',
                gap: '4px',
                alignItems: 'center',
              }}
            >
              <span>Date</span>
              <input
                className="sf-input"
                type="text"
                style={{ width: '130px' }}
              />
            </div>
            <span className="emp-sign-label">
              Signature of Employer With seal of Establishment
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EPFDeclarationForm;

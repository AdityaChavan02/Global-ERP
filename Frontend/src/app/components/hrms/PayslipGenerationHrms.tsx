import { useState, useEffect, useMemo } from "react";
import { Banknote, Eye, DollarSign, Check, FileText } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { buildPayslipHtml } from "../../utils/hrDocumentBuilders";
import { formatPayMonth, calculatePayslip } from "../../utils/payslipCalculator";
import {
  getEmployeesPaged,
  getPayslipsByMonth,
  getCurrentPayPeriod,
  generateBulkPayslips,
  generatePayslip as apiGeneratePayslip,
  PayslipData
} from "../../services/adminApi";
import { notify } from "../ui/notify";
import { downloadHtmlAsPdf } from "../../utils/pdfUtils";

interface MasterRecord {
  id: string;
  email: string;
  role: string;
  form: any;
  status: string;
  savedAt: string;
  ctcPA?: number | null;
  [key: string]: any;
}

/**
 * F1 - stripped to the automated path only. Month, year and working days
 * are no longer inputs: the backend (GET /payslips/current-period) always
 * runs on the real current month, with the real calendar-day count for it,
 * and a per-employee LOP default derived from that employee's own
 * attendance this month. HR only edits LOP when the derived number is
 * wrong; net payable / paid days recompute live from that edit.
 */
export default function PayslipGenerationHrms() {
  const [masterData, setMasterData] = useState<MasterRecord[]>([]);
  const [payslipMonth, setPayslipMonth] = useState<number | null>(null);
  const [payslipYear, setPayslipYear] = useState<number | null>(null);
  const [payslipTotalDays, setPayslipTotalDays] = useState<number | null>(null);
  const [payslipLopMap, setPayslipLopMap] = useState<Record<string, number>>({});
  const [periodLoading, setPeriodLoading] = useState(true);
  const [payslipGenerating, setPayslipGenerating] = useState<string | null>(null);
  const [payslipHistory, setPayslipHistory] = useState<PayslipData[]>([]);
  const [payslipShowHistory, setPayslipShowHistory] = useState(false);
  const [payslipHistoryLoading, setPayslipHistoryLoading] = useState(false);

  useEffect(() => {
    getEmployeesPaged({ limit: 1000 }).then((res: any) => {
      if (res && res.success && res.data) {
        setMasterData(res.data.map((m: any) => ({
          id: m.EMPNO,
          candidateId: m.candidateId || undefined,
          savedAt: m.created_at || m.updated_at,
          ctcPA: m.ctcPA || m.formData?.ctcPA || m.formData?.annualCTC || "",
          ctcBreakdown: m.ctcBreakdown || m.formData?.ctcBreakdown || null,
          form: {
            ...m,
            employeeNumber: m.EMPNO,
          }
        })));
      }
    }).catch(err => {
      console.error("Failed to load master data", err);
    });
  }, []);

  useEffect(() => {
    getCurrentPayPeriod()
      .then((res) => {
        if (res.success) {
          setPayslipMonth(res.month);
          setPayslipYear(res.year);
          setPayslipTotalDays(res.totalDays);
          // Attendance-derived defaults (FULL_DAY penalty = 1, HALF_DAY = 0.5).
          // HR can still override any row before generating.
          setPayslipLopMap(res.lopByEmpNo ?? {});
        }
      })
      .catch((err) => {
        console.error("Failed to load current pay period", err);
        notify.error("Could not load the current pay period from the server.");
      })
      .finally(() => setPeriodLoading(false));
  }, []);

  const loadPayslipHistory = async (month: number, year: number) => {
    setPayslipHistoryLoading(true);
    try {
      const res = await getPayslipsByMonth(month, year);
      if (res.success) {
        setPayslipHistory(res.data);
      }
    } catch (e) {
      console.error("Failed to load payslip history:", e);
    } finally {
      setPayslipHistoryLoading(false);
    }
  };

  const payslipEligibleEmployees = useMemo(() => {
    return masterData.filter(r => {
      const ctc = Number(r.ctcPA || 0);
      return ctc > 0;
    });
  }, [masterData]);

  const handleGeneratePayslipNew = async (record: MasterRecord) => {
    if (!payslipMonth || !payslipYear || !payslipTotalDays) return;
    const ctcVal = Number(record.ctcPA || 0);
    if (ctcVal <= 0) {
      notify.error("CTC not set for this employee. Please set CTC first.");
      return;
    }

    const lopDays = payslipLopMap[record.id] || 0;
    const result = calculatePayslip(
      ctcVal,
      payslipTotalDays,
      lopDays,
      {
        empNo: record.id,
        employeeName: record.form.name || "Employee",
        designation: record.form.designation || "N/A",
        department: record.form.department || "N/A",
        employmentType: record.form.employmentType,
      },
      payslipMonth,
      payslipYear
    );

    const payslipData = {
      employeeCode: result.empNo,
      employeeName: result.employeeName,
      dateOfJoining: (record.form as any)?.employment?.[0]?.doj || (record.savedAt ? new Date(record.savedAt).toLocaleDateString("en-GB") : "-"),
      designation: result.designation,
      workingDays: result.totalDays,
      lopDays: result.lopDays,
      bankName: (record.form as any)?.bankName || "-",
      bankAccount: (record.form as any)?.bankAccountNumber || "-",
      uan: (record.form as any)?.uanNumber || "-",
      pan: (record.form as any)?.panNo || "-",
      payMonth: formatPayMonth(result.payMonth, result.payYear),
      earnings: [
        { name: "Basic Salary", amount: result.basicSalary, ytd: result.fullMonthly.basicSalary * payslipMonth },
        { name: "House Rent Allowance (HRA)", amount: result.hra, ytd: result.fullMonthly.hra * payslipMonth },
        { name: "Conveyance Allowance", amount: result.conveyance, ytd: result.fullMonthly.conveyance * payslipMonth },
        { name: "Medical Allowance", amount: result.medicalAllowance, ytd: result.fullMonthly.medicalAllowance * payslipMonth },
        { name: "Special / Flexi Allowance", amount: result.flexiAllowance, ytd: result.fullMonthly.flexiAllowance * payslipMonth },
      ],
      deductions: [
        { name: "Provident Fund (EPF)", amount: result.epf, ytd: result.fullMonthly.epf * payslipMonth },
        { name: "Professional Tax (PT)", amount: result.pt, ytd: result.fullMonthly.pt * payslipMonth },
        { name: "ESI Contribution", amount: result.esi, ytd: result.fullMonthly.esi * payslipMonth },
        { name: "TDS / Income Tax", amount: result.tds, ytd: result.fullMonthly.tds * payslipMonth },
      ],
      employerContributes: [
        { name: "Employer PF Contribution", amount: result.employerEpf, ytd: result.fullMonthly.employerEpf * payslipMonth },
        { name: "Employer ESI Contribution", amount: result.employerEsi, ytd: result.fullMonthly.employerEsi * payslipMonth },
      ],
    };
    downloadHtmlAsPdf(buildPayslipHtml(payslipData), "Payslip.pdf");

    setPayslipGenerating(record.id);
    try {
      await apiGeneratePayslip(result);
      notify.success(`Payslip generated for ${result.employeeName} - ${formatPayMonth(payslipMonth, payslipYear)}`);
      await loadPayslipHistory(payslipMonth, payslipYear);
    } catch (e: any) {
      console.error("Failed to save payslip:", e);
      notify.error(e.message || "Payslip printed but failed to save to database");
    } finally {
      setPayslipGenerating(null);
    }
  };

  const handleBulkGeneratePayslips = async () => {
    if (!payslipMonth || !payslipYear || !payslipTotalDays) return;
    if (payslipEligibleEmployees.length === 0) {
      notify.error("No employees with CTC set.");
      return;
    }

    setPayslipGenerating("bulk");
    try {
      const payslips = payslipEligibleEmployees.map(record => {
        const ctcVal = Number(record.ctcPA || 0);
        const lopDays = payslipLopMap[record.id] || 0;
        return calculatePayslip(
          ctcVal,
          payslipTotalDays,
          lopDays,
          {
            empNo: record.id,
            employeeName: record.form.name || "Employee",
            designation: record.form.designation || "N/A",
            department: record.form.department || "N/A",
            employmentType: record.form.employmentType,
          },
          payslipMonth,
          payslipYear
        );
      });

      const res = await generateBulkPayslips(payslips);
      notify.success(`Generated ${res.generated} payslips for ${formatPayMonth(payslipMonth, payslipYear)}${res.failed > 0 ? ` (${res.failed} failed)` : ""}`);
      await loadPayslipHistory(payslipMonth, payslipYear);
    } catch (e: any) {
      console.error("Bulk payslip generation failed:", e);
      notify.error(e.message || "Failed to generate bulk payslips");
    } finally {
      setPayslipGenerating(null);
    }
  };

  const handleViewSavedPayslip = (p: PayslipData) => {
    const payslipData = {
      employeeCode: p.empNo,
      employeeName: p.employeeName,
      dateOfJoining: "-",
      designation: p.designation || "N/A",
      workingDays: p.totalDays,
      lopDays: p.lopDays,
      bankName: "-",
      bankAccount: "-",
      uan: "-",
      pan: "-",
      payMonth: formatPayMonth(p.payMonth, p.payYear),
      earnings: [
        { name: "Basic Salary", amount: p.basicSalary, ytd: 0 },
        { name: "House Rent Allowance (HRA)", amount: p.hra, ytd: 0 },
        { name: "Conveyance Allowance", amount: p.conveyance, ytd: 0 },
        { name: "Medical Allowance", amount: p.medicalAllowance, ytd: 0 },
        { name: "Special / Flexi Allowance", amount: p.flexiAllowance, ytd: 0 },
      ],
      deductions: [
        { name: "Provident Fund (EPF)", amount: p.epf, ytd: 0 },
        { name: "Professional Tax (PT)", amount: p.pt, ytd: 0 },
        { name: "ESI Contribution", amount: p.esi, ytd: 0 },
        { name: "TDS / Income Tax", amount: p.tds, ytd: 0 },
      ],
      employerContributes: [
        { name: "Employer PF Contribution", amount: p.employerEpf, ytd: 0 },
        { name: "Employer ESI Contribution", amount: p.employerEsi, ytd: 0 },
      ],
    };
    downloadHtmlAsPdf(buildPayslipHtml(payslipData), "Payslip.pdf");
  };

  return (
    <PageContainer title="Salary & Payroll">
      <div className="bg-card rounded-card p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-section font-bold text-foreground">
              Monthly Pay Slip Generation{payslipMonth && payslipYear ? ` - ${formatPayMonth(payslipMonth, payslipYear)}` : ""}
            </h3>
            <p className="text-caption text-muted-foreground">
              Working days and LOP are computed for you from this month's attendance - edit LOP only where it's wrong, then generate.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => { setPayslipShowHistory(!payslipShowHistory); if (!payslipShowHistory && payslipMonth && payslipYear) loadPayslipHistory(payslipMonth, payslipYear); }}
              className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-field text-caption font-medium border transition-colors ${payslipShowHistory ? "bg-primary/10 text-primary border-primary/30" : "bg-card text-foreground border-border hover:border-primary"}`}
            >
              <Eye className="w-3.5 h-3.5" /> {payslipShowHistory ? "Hide" : "View"} History
            </button>
            <button
              onClick={handleBulkGeneratePayslips}
              disabled={periodLoading || payslipGenerating === "bulk" || payslipEligibleEmployees.length === 0}
              className="inline-flex items-center gap-1.5 px-3 h-8 bg-primary hover:opacity-90 text-primary-foreground text-caption font-semibold rounded-field transition-opacity disabled:opacity-50"
            >
              {payslipGenerating === "bulk" ? "Generating…" : (<><Banknote className="w-3.5 h-3.5" /> Generate All Payslips</>)}
            </button>
          </div>
        </div>

        <div className="bg-card rounded-card border border-border overflow-hidden">
          <div className="overflow-x-auto min-w-0">
            <table className="w-full">
              <thead>
                <tr className="bg-table-header border-b border-border">
                  <th className="px-4 py-2.5 text-left text-muted-foreground whitespace-nowrap">EMPNO</th>
                  <th className="px-4 py-2.5 text-left text-muted-foreground whitespace-nowrap">Employee Name</th>
                  <th className="px-4 py-2.5 text-left text-muted-foreground whitespace-nowrap">Designation</th>
                  <th className="px-4 py-2.5 text-right text-muted-foreground whitespace-nowrap">Annual CTC</th>
                  <th className="px-4 py-2.5 text-right text-muted-foreground whitespace-nowrap">Monthly Gross</th>
                  <th className="px-4 py-2.5 text-center text-destructive whitespace-nowrap">LOP Days</th>
                  <th className="px-4 py-2.5 text-center text-muted-foreground whitespace-nowrap">Paid Days</th>
                  <th className="px-4 py-2.5 text-right text-good whitespace-nowrap">Net Payable</th>
                  <th className="px-4 py-2.5 text-center text-muted-foreground whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {periodLoading ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-muted-foreground">Loading current pay period...</td>
                  </tr>
                ) : payslipEligibleEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-muted-foreground">
                      <div className="flex flex-col items-center gap-2">
                        <DollarSign className="w-8 h-8 text-muted" />
                        <p className="font-medium text-body">No employees with CTC set</p>
                        <p className="text-caption">You need to set annual salary for employees first.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  payslipEligibleEmployees.map((record) => {
                    const ctcVal = Number(record.ctcPA || 0);
                    const lopDays = payslipLopMap[record.id] || 0;
                    const totalDays = payslipTotalDays ?? 30;
                    const result = calculatePayslip(
                      ctcVal,
                      totalDays,
                      lopDays,
                      {
                        empNo: record.id,
                        employeeName: record.form.name || "Employee",
                        designation: record.form.designation || "N/A",
                        department: record.form.department || "N/A",
                        employmentType: record.form.employmentType,
                      },
                      payslipMonth ?? 1,
                      payslipYear ?? new Date().getFullYear()
                    );
                    const existingPayslip = payslipHistory.find(p => p.empNo === record.id);
                    const hasLop = lopDays > 0;

                    return (
                      <tr key={record.id} className={`hover:bg-muted/50 transition-colors ${hasLop ? "bg-destructive/10" : ""}`}>
                        <td className="px-4 py-3 text-caption font-bold text-primary">{record.id}</td>
                        <td className="px-4 py-3">
                          <div className="text-body font-medium text-foreground">{record.form.name || "-"}</div>
                          <div className="text-caption text-muted-foreground">{record.form.department || ""}</div>
                        </td>
                        <td className="px-4 py-3 text-caption text-muted-foreground">{record.form.designation || "-"}</td>
                        <td className="px-4 py-3 text-caption text-right font-medium text-foreground">
                          ₹{ctcVal.toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-3 text-caption text-right font-medium text-foreground">
                          ₹{result.fullMonthly.grossEarnings.toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <input
                            type="number"
                            min={0}
                            max={totalDays}
                            step={0.5}
                            value={lopDays}
                            onChange={(e) => {
                              const val = Math.max(0, Math.min(totalDays, Number(e.target.value) || 0));
                              setPayslipLopMap(prev => ({ ...prev, [record.id]: val }));
                            }}
                            className={`w-16 text-center text-caption font-bold border rounded-field px-2 py-1.5 focus:ring-2 focus:ring-primary focus:outline-none ${hasLop ? "border-destructive bg-destructive/10 text-destructive" : "border-border bg-card text-foreground"}`}
                          />
                        </td>
                        <td className="px-4 py-3 text-center text-caption font-bold text-foreground">
                          {result.paidDays}/{totalDays}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className={`text-body font-bold ${hasLop ? "text-orange-600" : "text-good"}`}>
                            ₹{result.netPayable.toLocaleString("en-IN")}
                          </span>
                          {hasLop && (
                            <div className="text-caption text-destructive font-medium">
                              -₹{(result.fullMonthly.netPayable - result.netPayable).toLocaleString("en-IN")} deducted
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => handleGeneratePayslipNew(record)}
                              disabled={payslipGenerating === record.id}
                              className="px-2.5 py-1.5 bg-primary text-primary-foreground rounded-field text-caption font-bold hover:opacity-90 transition-colors disabled:opacity-50 flex items-center gap-1"
                              title="Generate & Print Payslip"
                            >
                              <FileText className="w-3 h-3" />
                              {payslipGenerating === record.id ? "..." : "Generate"}
                            </button>
                            {existingPayslip && (
                              <span className="text-caption text-good font-medium" title={`Generated on ${new Date(existingPayslip.generatedAt || "").toLocaleDateString("en-GB")}`}>
                                <Check className="w-3.5 h-3.5 inline" />
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {payslipShowHistory && payslipMonth && payslipYear && (
          <div className="bg-card rounded-card border border-border p-6 mt-6">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-body font-bold text-foreground">
                Generated Payslips - {formatPayMonth(payslipMonth, payslipYear)}
              </h4>
              <button
                onClick={() => loadPayslipHistory(payslipMonth, payslipYear)}
                className="text-caption text-primary font-medium hover:underline"
              >
                Refresh
              </button>
            </div>

            {payslipHistoryLoading ? (
              <div className="text-center py-8 text-muted-foreground text-body">Loading...</div>
            ) : payslipHistory.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-body">
                No payslips generated for {formatPayMonth(payslipMonth, payslipYear)} yet.
              </div>
            ) : (
              <div className="overflow-x-auto min-w-0">
                <table className="w-full text-caption">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="px-3 py-2 text-left font-bold">EMPNO</th>
                      <th className="px-3 py-2 text-left font-bold">Name</th>
                      <th className="px-3 py-2 text-center font-bold">LOP</th>
                      <th className="px-3 py-2 text-right font-bold">Gross</th>
                      <th className="px-3 py-2 text-right font-bold">Deductions</th>
                      <th className="px-3 py-2 text-right font-bold">Net Payable</th>
                      <th className="px-3 py-2 text-center font-bold">Generated</th>
                      <th className="px-3 py-2 text-center font-bold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {payslipHistory.map((p) => (
                      <tr key={p.id} className="hover:bg-muted/50">
                        <td className="px-3 py-2 font-bold text-primary">{p.empNo}</td>
                        <td className="px-3 py-2 font-medium text-foreground">{p.employeeName}</td>
                        <td className="px-3 py-2 text-center">
                          {p.lopDays > 0 ? (
                            <span className="text-destructive font-bold">{p.lopDays}</span>
                          ) : (
                            <span className="text-muted-foreground">0</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-medium">₹{Math.round(p.grossEarnings).toLocaleString("en-IN")}</td>
                        <td className="px-3 py-2 text-right font-medium text-destructive">₹{Math.round(p.totalDeductions).toLocaleString("en-IN")}</td>
                        <td className="px-3 py-2 text-right font-bold text-good">₹{Math.round(p.netPayable).toLocaleString("en-IN")}</td>
                        <td className="px-3 py-2 text-center text-muted-foreground">
                          {p.generatedAt ? new Date(p.generatedAt).toLocaleDateString("en-GB") : "-"}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <button
                            onClick={() => handleViewSavedPayslip(p)}
                            className="px-2 py-1 bg-primary/10 text-primary rounded text-caption font-bold hover:bg-primary/20 transition-colors"
                          >
                            <Eye className="w-3 h-3 inline mr-0.5" /> View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </PageContainer>
  );
}

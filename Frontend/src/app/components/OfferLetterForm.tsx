import { useRef, useState } from "react";
import { Briefcase, UserCheck } from "lucide-react";
import { calculateCTCBreakdown } from "../utils/ctcCalculator";
import { useFormNavigation } from "../hooks/useFormNavigation";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

interface OfferLetterFormProps {
  onClose: () => void;
  onSubmit: (data: any) => void;
  initial?: Partial<Record<string, string>>;
}

export default function OfferLetterForm({ onClose, onSubmit, initial }: OfferLetterFormProps) {
  const containerRef = useRef<any>(null);
  useFormNavigation(containerRef);

  const [employmentType, setEmploymentType] = useState<"fulltime" | "consultant">("fulltime");
  const [formData, setFormData] = useState(() => ({
    name: "",
    email: "",
    positionTitle: "",
    currentDate: new Date().toISOString().split("T")[0],
    doj: "",
    location: "",
    designation: "",
    department: "",
    signByDate: "",
    reportingPerson: "",
    salaryType: "CTC",
    ctcPA: "",
    tdsOverridePA: "",
    monthlyGrossFee: "",
    ...initial,
  }));

  const set = (key: string, val: string) => setFormData(prev => ({ ...prev, [key]: val }));
  const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

  const calcFullTime = () => {
    const ctc = parseFloat(formData.ctcPA) || 0;
    const tdsOverride = formData.tdsOverridePA.trim()
      ? parseFloat(formData.tdsOverridePA)
      : null;
    const breakdown = calculateCTCBreakdown(ctc, { tdsOverride });

    return {
      ctc,
      basicSalary: breakdown.basicSalary,
      basicPlusDa: breakdown.basicPlusDa,
      da: breakdown.da,
      hra: breakdown.hra,
      conveyance: breakdown.conveyance,
      conveyanceAllowance: breakdown.conveyanceAllowance,
      medicalAllowance: breakdown.medicalAllowance,
      statutoryBonus: 0,
      flexiAllowance: breakdown.flexiAllowance,
      grossSalary: breakdown.grossSalary,
      pfEmployee: breakdown.pf,
      pfEmployer: breakdown.pfEmployer,
      esicEmployee: breakdown.esi,
      esicEmployer: breakdown.esiEmployer,
      gratuity: breakdown.gratuity,
      reimbursement: breakdown.reimbursement,
      variable: breakdown.variable,
      pt: breakdown.pt,
      tds: breakdown.tds,
      tdsOverridePA: formData.tdsOverridePA,
      statutoryBenefitsTotal: breakdown.totalEmployerContribution,
      totalEmployerContribution: breakdown.totalEmployerContribution,
      totalBenefits: breakdown.totalBenefits,
      totalCTC: breakdown.totalCTC,
      netHomeSalary: breakdown.netSalary,
      monthlyBreakdown: breakdown.monthlyBreakdown,
    };
  };

  const calcConsultant = () => {
    const monthlyGrossFee = parseFloat(formData.monthlyGrossFee) || 0;
    const tds = monthlyGrossFee * 0.1;
    const netMonthlyFee = monthlyGrossFee - tds;
    return { monthlyGrossFee, tds, netMonthlyFee };
  };

  const ftSalary = calcFullTime();
  const conSalary = calcConsultant();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (employmentType === "fulltime") {
      onSubmit({ ...formData, employmentType: "fulltime", ...calcFullTime() });
    } else {
      onSubmit({ ...formData, employmentType: "consultant", ...calcConsultant() });
    }
  };

  const employeeFields = [
    { label: "Full Name *", key: "name", ph: "Enter full name", type: "text" },
    { label: "Email *", key: "email", ph: "e.g. candidate@example.com", type: "email" },
    { label: "Designation *", key: "designation", ph: "e.g. Senior Engineer", type: "text" },
    { label: "Department *", key: "department", ph: "e.g. Engineering", type: "text" },
    { label: "Location *", key: "location", ph: "e.g. Mumbai Office", type: "text" },
    { label: "Reporting Person *", key: "reportingPerson", ph: "Reporting manager name", type: "text" },
    { label: "Current Date *", key: "currentDate", ph: "", type: "date" },
    { label: "Date of Joining *", key: "doj", ph: "", type: "date" },
    { label: "Sign By Date *", key: "signByDate", ph: "", type: "date" },
  ];

  const autoComponents = [
    { label: "BASIC + DA", annual: ftSalary.basicPlusDa, monthly: ftSalary.basicPlusDa / 12 },
    { label: "HRA", annual: ftSalary.hra, monthly: ftSalary.hra / 12 },
    { label: "Conveyance", annual: ftSalary.conveyance, monthly: ftSalary.conveyance / 12 },
    { label: "Medical Allowance", annual: ftSalary.medicalAllowance, monthly: ftSalary.medicalAllowance / 12 },
    { label: "Flexi Allowance", annual: ftSalary.flexiAllowance, monthly: ftSalary.flexiAllowance / 12 },
    { label: "Gross Salary", annual: ftSalary.grossSalary, monthly: ftSalary.grossSalary / 12 },
    { label: "PT", annual: ftSalary.pt, monthly: ftSalary.pt / 12 },
    { label: "PF", annual: ftSalary.pfEmployee, monthly: ftSalary.pfEmployee / 12 },
    { label: "ESI", annual: ftSalary.esicEmployee, monthly: ftSalary.esicEmployee / 12 },
    { label: "TDS", annual: ftSalary.tds, monthly: ftSalary.tds / 12 },
    { label: "Net Salary", annual: ftSalary.netHomeSalary, monthly: ftSalary.netHomeSalary / 12 },
    { label: "Employer PF", annual: ftSalary.pfEmployer, monthly: ftSalary.pfEmployer / 12 },
    { label: "Employer ESI", annual: ftSalary.esicEmployer, monthly: ftSalary.esicEmployer / 12 },
    { label: "Gratuity", annual: ftSalary.gratuity, monthly: ftSalary.gratuity / 12 },
    { label: "Reimbursement", annual: ftSalary.reimbursement, monthly: ftSalary.reimbursement / 12 },
    { label: "Variable", annual: ftSalary.variable, monthly: ftSalary.variable / 12 },
    { label: "Total CTC", annual: ftSalary.totalCTC, monthly: ftSalary.totalCTC / 12 },
  ];

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-section">Offer Letter Template</DialogTitle>
        </DialogHeader>

        <form ref={containerRef} onSubmit={handleSubmit} className="space-y-4">
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setEmploymentType("fulltime")}
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-field border-2 font-medium text-body transition-all ${
                employmentType === "fulltime"
                  ? "border-primary bg-primary text-primary-foreground shadow-raised"
                  : "border-border bg-card text-muted-foreground hover:border-border"
              }`}
            >
              <Briefcase className="w-4 h-4" />
              Full Time (CTC Basis)
            </button>
            <button
              type="button"
              onClick={() => setEmploymentType("consultant")}
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-field border-2 font-medium text-body transition-all ${
                employmentType === "consultant"
                  ? "border-primary bg-primary text-primary-foreground shadow-raised"
                  : "border-border bg-card text-muted-foreground hover:border-border"
              }`}
            >
              <UserCheck className="w-4 h-4" />
              Consultant (Monthly Basis)
            </button>
          </div>

          <div className="bg-muted border border-border rounded-card p-3">
            <h3 className="text-label text-primary mb-2">Employee Information</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {employeeFields.map(({ label, key, ph, type }) => (
                <div key={key} className="space-y-1">
                  <Label className="text-caption">{label}</Label>
                  <Input
                    type={type}
                    required
                    value={(formData as any)[key]}
                    onChange={e => set(key, e.target.value)}
                    placeholder={ph}
                  />
                </div>
              ))}
            </div>
          </div>

          {employmentType === "fulltime" && (
            <>
              <div className="bg-primary/10 border border-primary/20 rounded-card p-3">
                <h3 className="text-label text-primary mb-2">Salary Structure - Annexure 1 (CTC Basis)</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                  <div className="space-y-1">
                    <Label className="text-caption">CTC Per Annum (Rs.) *</Label>
                    <Input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={formData.ctcPA}
                      onChange={e => set("ctcPA", e.target.value)}
                      className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      placeholder="e.g. 910000"
                    />
                  </div>
                  <div className="bg-card rounded-card p-3 border-2 border-brand-2">
                    <Label className="text-caption text-muted-foreground">BASIC + DA (50% of CTC)</Label>
                    <p className="text-section text-primary">Rs. {fmt(ftSalary.basicPlusDa)}</p>
                    <p className="text-caption text-muted-foreground/70">PM: Rs. {fmt(ftSalary.basicPlusDa / 12)}</p>
                  </div>
                </div>

                <div className="bg-card rounded-card border border-border overflow-hidden">
                  <Table className="text-caption">
                    <TableHeader>
                      <TableRow className="bg-muted">
                        <TableHead className="text-overline text-foreground">Components</TableHead>
                        <TableHead className="text-overline text-foreground text-right">Annual</TableHead>
                        <TableHead className="text-overline text-foreground text-right">Monthly</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {autoComponents.map(row => (
                        <TableRow key={row.label} className={row.label === "Gross Salary" || row.label === "Net Salary" || row.label === "Total CTC" ? "bg-warn-soft font-semibold" : ""}>
                          <TableCell className="py-1 text-foreground text-caption">{row.label}</TableCell>
                          <TableCell className="py-1 text-right text-foreground text-caption tabular">Rs. {fmt(row.annual)}</TableCell>
                          <TableCell className="py-1 text-right text-foreground text-caption tabular">Rs. {fmt(row.monthly)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              <div className="rounded-card p-4 text-primary-foreground bg-gradient-to-br from-primary to-brand-2">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[
                    { label: "Gross Salary (PM)", val: ftSalary.grossSalary / 12 },
                    { label: "Gross Salary (PA)", val: ftSalary.grossSalary },
                    { label: "Net Salary (PM)", val: ftSalary.netHomeSalary / 12 },
                    { label: "Net Salary (PA)", val: ftSalary.netHomeSalary },
                  ].map(({ label, val }) => (
                    <div key={label}>
                      <p className="text-caption opacity-80 mb-0.5">{label}</p>
                      <p className="text-section font-bold">Rs. {fmt(val)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {employmentType === "consultant" && (
            <>
              <div className="bg-primary/10 border border-primary/20 rounded-card p-3">
                <h3 className="text-label text-primary mb-2">Fee Structure - Annexure 1 (Monthly Basis)</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label className="text-caption">Monthly Gross Fee (Rs.) *</Label>
                    <Input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={formData.monthlyGrossFee}
                      onChange={e => set("monthlyGrossFee", e.target.value)}
                      placeholder="e.g. 50000"
                    />
                  </div>

                  <div className="bg-card rounded-card p-3 border border-border">
                    <Label className="text-caption text-muted-foreground">TDS Deduction (10%)</Label>
                    <p className="text-body font-semibold text-crit">- Rs. {fmt(conSalary.tds)}</p>
                  </div>

                  <div className="bg-card rounded-card p-3 border-2 border-brand-2">
                    <Label className="text-caption text-muted-foreground">Net Monthly Fee</Label>
                    <p className="text-section text-primary">Rs. {fmt(conSalary.netMonthlyFee)}</p>
                  </div>
                </div>
              </div>

              <div className="rounded-card p-4 text-primary-foreground bg-gradient-to-br from-primary to-brand-2">
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: "Monthly Gross Fee", val: conSalary.monthlyGrossFee },
                    { label: "TDS (10%)", val: conSalary.tds },
                    { label: "Net Monthly Fee", val: conSalary.netMonthlyFee },
                  ].map(({ label, val }) => (
                    <div key={label}>
                      <p className="text-caption opacity-80 mb-0.5">{label}</p>
                      <p className="text-section font-bold">Rs. {fmt(val)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" onClick={onClose} className="flex-1">
              Cancel
            </Button>
            <Button type="submit" className="flex-1">
              Generate Offer Letter
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

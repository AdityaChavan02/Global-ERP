import { useRef, useState } from "react";
import { Briefcase } from "lucide-react";
import { useFormNavigation } from "../hooks/useFormNavigation";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

interface RelievingFormProps {
    onClose: () => void;
    onSubmit: (data: any) => void;
}

export default function RelievingForm({ onClose, onSubmit }: RelievingFormProps) {
  const containerRef = useRef<any>(null);
  useFormNavigation(containerRef);

    const [formData, setFormData] = useState({
        name: "",
        employeeId: "",
        designation: "",
        department: "",
        lastWorkingDay: "",
        relievingDate: new Date().toISOString().split("T")[0],
        reportingManager: "",
        reason: "",
        letterType: "RELIEVING",
    });

    const set = (key: string, value: string) => setFormData((prev) => ({ ...prev, [key]: value }));

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSubmit(formData);
    };

    return (
        <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
            <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="text-section">Relieving Letter Template</DialogTitle>
                </DialogHeader>

                <form ref={containerRef} onSubmit={handleSubmit} className="space-y-6">
                    <div className="flex items-center gap-2 text-label text-primary">
                        <Briefcase className="w-4 h-4" />
                        Employee Details
                    </div>

                    <div className="flex gap-2">
                        {([["RELIEVING", "Relieving letter"], ["TERMINATION", "Termination letter"]] as const).map(([v, label]) => (
                            <Button key={v} type="button" size="sm" variant={formData.letterType === v ? "default" : "outline"} onClick={() => set("letterType", v)}>{label}</Button>
                        ))}
                    </div>

                    <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4">
                        {[
                            { label: "Full Name *", key: "name", type: "text", placeholder: "Enter employee name" },
                            { label: "Employee No. *", key: "employeeId", type: "text", placeholder: "Enter Employee No." },
                            { label: "Designation *", key: "designation", type: "text", placeholder: "Enter designation" },
                            { label: "Department *", key: "department", type: "text", placeholder: "Enter department" },
                            { label: "Last Working Day *", key: "lastWorkingDay", type: "date", placeholder: "" },
                            { label: "Relieving Date *", key: "relievingDate", type: "date", placeholder: "" },
                            { label: "Reporting Manager *", key: "reportingManager", type: "text", placeholder: "Enter reporting manager" },
                            { label: "Reason / Remarks", key: "reason", type: "text", placeholder: "Optional reason or remarks" },
                        ].map((field) => (
                            <div key={field.key} className={field.key === "reason" ? "@lg:col-span-2 space-y-1.5" : "space-y-1.5"}>
                                <Label className="text-label">{field.label}</Label>
                                <Input
                                    type={field.type}
                                    required={field.key !== "reason"}
                                    value={(formData as any)[field.key]}
                                    onChange={(e) => set(field.key, e.target.value)}
                                    placeholder={field.placeholder}
                                />
                            </div>
                        ))}
                    </div>

                    <div className="flex gap-3 pt-2">
                        <Button type="button" variant="outline" onClick={onClose} className="flex-1">
                            Cancel
                        </Button>
                        <Button type="submit" className="flex-1">
                            Generate {formData.letterType === "TERMINATION" ? "Termination" : "Relieving"} Letter
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

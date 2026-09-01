import { useRef, useState } from "react";
import { Briefcase, X } from "lucide-react";
import { useFormNavigation } from "../hooks/useFormNavigation";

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
    });

    const set = (key: string, value: string) => setFormData((prev) => ({ ...prev, [key]: value }));

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSubmit(formData);
    };

    return (
        <div ref={containerRef} className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-card rounded-2xl shadow-xl w-full max-w-3xl my-8" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-6 py-4 border-b border-border rounded-t-2xl" style={{ backgroundColor: "#010073" }}>
                    <h2 className="text-xl font-semibold text-primary-foreground">Relieving Letter Template</h2>
                    <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-card/10 text-primary-foreground transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-6">
                    <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                        <Briefcase className="w-4 h-4" />
                        Employee Details
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                            <div key={field.key} className={field.key === "reason" ? "md:col-span-2" : ""}>
                                <label className="block text-sm font-medium text-foreground mb-1.5">{field.label}</label>
                                <input
                                    type={field.type}
                                    required={field.key !== "reason"}
                                    value={(formData as any)[field.key]}
                                    onChange={(e) => set(field.key, e.target.value)}
                                    className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                                    placeholder={field.placeholder}
                                />
                            </div>
                        ))}
                    </div>

                    <div className="flex gap-3 pt-2">
                        <button type="button" onClick={onClose} className="flex-1 px-4 py-2.5 border border-border rounded-lg text-sm font-medium text-foreground hover:bg-muted transition-colors">
                            Cancel
                        </button>
                        <button type="submit" className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-primary-foreground transition-colors" style={{ backgroundColor: "#010073" }}>
                            Generate Relieving Letter
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
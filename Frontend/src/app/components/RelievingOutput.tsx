import { useEffect, useState } from "react";
import { request } from "../services/apiClient";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { COMPANY_INFO } from "../lib/docTemplates/companyInfo";

interface RelievingOutputProps {
    data: any;
    onClose: () => void;
}

export default function RelievingOutput({ data, onClose }: RelievingOutputProps) {
    const termination = data.letterType === "TERMINATION";
    const [letterNo, setLetterNo] = useState<string | null>(null);
    const [noError, setNoError] = useState(false);
    useEffect(() => {
        let alive = true;
        request<{ success: boolean; letterNo?: string }>(`/hr-reports/letters/issue`, { method: "POST", body: JSON.stringify({ series: data.letterType === "TERMINATION" ? "TERMINATION" : "RELIEVING", employeeId: data.employeeId, name: data.name, lastWorkingDay: data.lastWorkingDay }) })
            .then((r) => { if (alive) { if (r.success && r.letterNo) setLetterNo(r.letterNo); else setNoError(true); } })
            .catch(() => alive && setNoError(true));
        return () => { alive = false; };
    }, [data.employeeId, data.name, data.letterType, data.lastWorkingDay]);
    const formatDate = (dateString: string) => {
        if (!dateString) return "";
        const date = new Date(dateString);
        return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    };

    return (
        <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
            <DialogContent
                resizable
                resizeKey="global-erp.relievingletter.width"
                defaultWidth={896}
                minWidth={640}
                className="max-h-[92vh] flex flex-col p-0 gap-0"
            >
                <DialogHeader className="px-6 py-3 border-b border-border flex-row items-center justify-between space-y-0">
                    <DialogTitle className="text-section text-primary">{termination ? "Termination" : "Relieving"} Letter - {data.name}</DialogTitle>
                    <Button size="sm" onClick={() => window.print()} className="mr-8">
                        Print / Download
                    </Button>
                </DialogHeader>

                <div id="printable-area" className="overflow-y-auto flex-1 bg-muted p-4 print:p-0 print:overflow-visible print:bg-card print:absolute print:inset-0">
                    <style>{`
                        @media print {
                            body * { visibility: hidden; }
                            #printable-area, #printable-area * { visibility: visible; }
                            #printable-area { position: absolute; left: 0; top: 0; width: 100%; margin: 0; padding: 0; }
                            .fixed { position: absolute !important; }
                        }
                    `}</style>
                    <div className="bg-card rounded-card shadow-flat p-10 text-caption leading-7 text-foreground" style={{ fontFamily: "Arial, sans-serif" }}>
                        <div className="flex justify-between mb-8">
                            <span className="font-mono">{letterNo ?? (noError ? "Number not available (HR only)" : "Numbering.")}</span>
                            <span>{formatDate(data.relievingDate)}</span>
                        </div>

                        <p className="mb-6">To,</p>
                        <p className="font-semibold mb-6">{data.name}</p>

                        <p className="mb-6"><strong>Subject:</strong> {termination ? "Termination of employment" : "Relieving Letter"}</p>

                        <p className="mb-4">Dear {data.name},</p>
                        {termination ? (
                            <>
                                <p className="mb-4 text-justify">
                                    This is to inform you that your employment as <strong>{data.designation}</strong> in the <strong>{data.department}</strong> department is terminated with effect from <strong>{formatDate(data.lastWorkingDay)}</strong>.
                                </p>
                                <p className="mb-4 text-justify">
                                    Please complete the exit and no-dues process, hand over all responsibilities and company property to <strong>{data.reportingManager}</strong>, and collect your final settlement as per company policy.
                                </p>
                            </>
                        ) : (
                            <>
                                <p className="mb-4 text-justify">
                                    This is to confirm that you have been relieved from your position of <strong>{data.designation}</strong> in the <strong>{data.department}</strong> department with effect from <strong>{formatDate(data.lastWorkingDay)}</strong>.
                                </p>
                                <p className="mb-4 text-justify">
                                    We acknowledge your contribution during your tenure and appreciate the efforts you have made as part of our organization. Your reporting manager was <strong>{data.reportingManager}</strong>.
                                </p>
                            </>
                        )}
                        {data.reason ? (
                            <p className="mb-4 text-justify">
                                Remarks: {data.reason}
                            </p>
                        ) : null}
                        {!termination && <p className="mb-4 text-justify">We wish you the very best in your future endeavors.</p>}

                        <div className="mt-12">
                            <p>Regards,</p>
                            <p className="mt-10 font-semibold">For {COMPANY_INFO.name}</p>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

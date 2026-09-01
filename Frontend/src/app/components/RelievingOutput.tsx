import { X } from "lucide-react";

interface RelievingOutputProps {
    data: any;
    onClose: () => void;
}

export default function RelievingOutput({ data, onClose }: RelievingOutputProps) {
    const formatDate = (dateString: string) => {
        if (!dateString) return "";
        const date = new Date(dateString);
        return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    };

    return (
        <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center p-4">
            <div className="bg-card rounded-2xl shadow-xl w-full max-w-4xl flex flex-col" style={{ maxHeight: "92vh" }} onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-6 py-3 border-b border-border flex-shrink-0">
                    <h2 className="text-sm font-semibold text-primary">Relieving Letter — {data.name}</h2>
                    <div className="flex gap-2">
                        <button onClick={() => window.print()} className="px-4 py-1.5 rounded-lg text-xs font-medium text-primary-foreground hover:opacity-90" style={{ backgroundColor: "#010073" }}>
                            Print / Download
                        </button>
                        <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-muted text-muted-foreground">
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                <div id="printable-area" className="overflow-y-auto flex-1 bg-muted p-4 print:p-0 print:overflow-visible print:bg-card print:absolute print:inset-0">
                    <style>{`
                        @media print {
                            body * { visibility: hidden; }
                            #printable-area, #printable-area * { visibility: visible; }
                            #printable-area { position: absolute; left: 0; top: 0; width: 100%; margin: 0; padding: 0; }
                            .fixed { position: absolute !important; }
                        }
                    `}</style>
                    <div className="bg-card rounded-xl shadow-sm p-10 text-caption leading-7 text-foreground" style={{ fontFamily: "Arial, sans-serif" }}>
                        <div className="text-right mb-8">{formatDate(data.relievingDate)}</div>

                        <p className="mb-6">To,</p>
                        <p className="font-semibold mb-6">{data.name}</p>

                        <p className="mb-6"><strong>Subject:</strong> Relieving Letter</p>

                        <p className="mb-4">Dear {data.name},</p>
                        <p className="mb-4 text-justify">
                            This is to confirm that you have been relieved from your position of <strong>{data.designation}</strong> in the <strong>{data.department}</strong> department with effect from <strong>{formatDate(data.lastWorkingDay)}</strong>.
                        </p>
                        <p className="mb-4 text-justify">
                            We acknowledge your contribution during your tenure and appreciate the efforts you have made as part of our organization. Your reporting manager was <strong>{data.reportingManager}</strong>.
                        </p>
                        {data.reason ? (
                            <p className="mb-4 text-justify">
                                Remarks: {data.reason}
                            </p>
                        ) : null}
                        <p className="mb-4 text-justify">We wish you the very best in your future endeavors.</p>

                        <div className="mt-12">
                            <p>Regards,</p>
                            <p className="mt-10 font-semibold">For Global-ERP</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
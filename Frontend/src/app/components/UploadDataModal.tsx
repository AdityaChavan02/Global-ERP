import type { LucideIcon } from 'lucide-react';
import {
    BriefcaseBusiness,
    ClipboardList,
    FileText,
    Handshake,
    Laptop,
    Paperclip,
    UserPlus,
    X,
} from 'lucide-react';

interface UploadDataModalProps {
    open: boolean;
    onClose: () => void;
    onAttachFile: () => void;
    onItAssetForm: () => void;
}

interface UploadAction {
    label: string;
    Icon: LucideIcon;
    onClick?: () => void;
    disabled?: boolean;
}

export default function UploadDataModal({
    open,
    onClose,
    onAttachFile,
    onItAssetForm,
}: UploadDataModalProps) {
    if (!open) return null;

    const actions: UploadAction[] = [
        { label: 'Onboarding Form', Icon: ClipboardList, disabled: true },
        { label: 'Relieving Form', Icon: FileText, disabled: true },
        { label: 'Offer Letter Template', Icon: BriefcaseBusiness, disabled: true },
        { label: 'Add new recruit', Icon: UserPlus, disabled: true },
        { label: 'Add new vendor', Icon: Handshake, disabled: true },
        { label: 'Attach file', Icon: Paperclip, onClick: onAttachFile },
        { label: 'IT asset form', Icon: Laptop, onClick: onItAssetForm },
    ];

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6"
            onClick={onClose}
        >
            <div
                className="w-full max-w-xl rounded-3xl bg-white p-8 shadow-2xl"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="mb-8 flex items-center justify-between">
                    <h2 className="text-2xl font-bold text-gray-900">Upload Data</h2>
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800"
                        title="Close upload data"
                    >
                        <X className="h-6 w-6" />
                    </button>
                </div>

                <div className="space-y-4">
                    {actions.map(({ label, Icon, onClick, disabled }) => (
                        <button
                            key={label}
                            type="button"
                            disabled={disabled}
                            onClick={onClick}
                            className={`flex w-full items-center gap-5 rounded-2xl border border-gray-200 px-8 py-5 text-left text-xl transition-colors ${
                                disabled
                                    ? 'cursor-not-allowed bg-gray-50 text-gray-400'
                                    : 'bg-white text-gray-800 hover:border-[#010073]/40 hover:bg-[#010073]/[0.03]'
                            }`}
                        >
                            <Icon className={`h-6 w-6 ${disabled ? 'text-gray-300' : 'text-[#010073]'}`} />
                            <span>{label}</span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

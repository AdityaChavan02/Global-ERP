import { FormEvent, useState } from 'react';
import { Loader2, Plus, Trash2, X } from 'lucide-react';
import { createItAssets, type ItAssetDraft, type ItAssetRecord } from '../services/itAssets';

interface ItAssetAssignmentModalProps {
    open: boolean;
    onClose: () => void;
    onSaved: (assets: ItAssetRecord[]) => void;
}

const createEmptyAsset = (): ItAssetDraft => ({
    assetName: '',
    assetId: '',
    dateAssigned: '',
    dateExpires: '',
    description: '',
});

const initialForm = {
    employeeId: '',
    employeeName: '',
    assets: [createEmptyAsset()],
};

export default function ItAssetAssignmentModal({
    open,
    onClose,
    onSaved,
}: ItAssetAssignmentModalProps) {
    const [form, setForm] = useState(initialForm);
    const [status, setStatus] = useState<'idle' | 'saving' | 'error'>('idle');
    const [message, setMessage] = useState('');

    if (!open) return null;

    const resetForm = () => {
        setForm({
            employeeId: '',
            employeeName: '',
            assets: [createEmptyAsset()],
        });
        setStatus('idle');
        setMessage('');
    };

    const handleClose = () => {
        if (status === 'saving') return;
        resetForm();
        onClose();
    };

    const updateAsset = (index: number, field: keyof ItAssetDraft, value: string) => {
        setForm((current) => ({
            ...current,
            assets: current.assets.map((asset, assetIndex) =>
                assetIndex === index ? { ...asset, [field]: value } : asset
            ),
        }));
    };

    const addAsset = () => {
        setForm((current) => ({
            ...current,
            assets: [...current.assets, createEmptyAsset()],
        }));
    };

    const removeAsset = (index: number) => {
        setForm((current) => ({
            ...current,
            assets: current.assets.filter((_, assetIndex) => assetIndex !== index),
        }));
    };

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setStatus('saving');
        setMessage('');

        try {
            const result = await createItAssets({
                employeeId: form.employeeId.trim(),
                employeeName: form.employeeName.trim(),
                assets: form.assets.map((asset) => ({
                    assetName: asset.assetName.trim(),
                    assetId: asset.assetId.trim(),
                    dateAssigned: asset.dateAssigned,
                    dateExpires: asset.dateExpires,
                    description: asset.description.trim(),
                })),
            });

            onSaved(result.assets);
            resetForm();
            onClose();
        } catch (error) {
            setStatus('error');
            setMessage(error instanceof Error ? error.message : 'Unable to save IT asset assignments');
        }
    };

    const assignedCount = form.assets.length;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-3 py-5">
            <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-9">
                <div className="mb-8 flex items-center justify-between">
                    <h2 className="text-2xl font-bold text-[#010073]">IT Asset Assignment</h2>
                    <button
                        type="button"
                        onClick={handleClose}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800"
                        title="Close IT asset form"
                    >
                        <X className="h-6 w-6" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-8">
                    <section className="rounded-2xl border border-gray-200 bg-gray-50 p-6">
                        <h3 className="mb-6 text-lg font-bold text-[#010073]">Employee Details</h3>
                        <div className="grid gap-6 md:grid-cols-2">
                            <label className="space-y-2 text-lg font-medium text-gray-700">
                                <span>Employee ID</span>
                                <input
                                    value={form.employeeId}
                                    onChange={(event) =>
                                        setForm((current) => ({ ...current, employeeId: event.target.value }))
                                    }
                                    required
                                    placeholder="Enter employee ID"
                                    className="w-full rounded-xl border border-gray-300 bg-white px-5 py-3 text-base outline-none transition-colors focus:border-[#010073]"
                                />
                            </label>

                            <label className="space-y-2 text-lg font-medium text-gray-700">
                                <span>Employee Name</span>
                                <input
                                    value={form.employeeName}
                                    onChange={(event) =>
                                        setForm((current) => ({ ...current, employeeName: event.target.value }))
                                    }
                                    required
                                    placeholder="Enter employee name"
                                    className="w-full rounded-xl border border-gray-300 bg-white px-5 py-3 text-base outline-none transition-colors focus:border-[#010073]"
                                />
                            </label>
                        </div>
                    </section>

                    <section>
                        <div className="mb-6 flex items-center justify-between gap-4">
                            <h3 className="text-lg font-bold text-[#010073]">Assets to Assign</h3>
                            <button
                                type="button"
                                onClick={addAsset}
                                className="flex items-center gap-2 rounded-xl bg-[#0dc74b] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#0bb843]"
                            >
                                <Plus className="h-5 w-5" />
                                Add Asset
                            </button>
                        </div>

                        <div className="space-y-5">
                            {form.assets.map((asset, index) => (
                                <div key={index} className="rounded-2xl border-2 border-gray-200 p-6">
                                    <div className="mb-6 flex items-center justify-between">
                                        <p className="text-sm font-bold uppercase tracking-wide text-gray-500">
                                            Asset {index + 1}
                                        </p>
                                        {form.assets.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => removeAsset(index)}
                                                className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600"
                                                title={`Remove asset ${index + 1}`}
                                            >
                                                <Trash2 className="h-5 w-5" />
                                            </button>
                                        )}
                                    </div>

                                    <div className="grid gap-6 md:grid-cols-2">
                                        <label className="space-y-2 text-lg font-medium text-gray-700">
                                            <span>Asset Name</span>
                                            <input
                                                value={asset.assetName}
                                                onChange={(event) => updateAsset(index, 'assetName', event.target.value)}
                                                required
                                                placeholder="e.g. MacBook Pro, Dell Monitor"
                                                className="w-full rounded-xl border border-gray-300 px-5 py-3 text-base outline-none transition-colors focus:border-[#010073]"
                                            />
                                        </label>

                                        <label className="space-y-2 text-lg font-medium text-gray-700">
                                            <span>Asset ID</span>
                                            <input
                                                value={asset.assetId}
                                                onChange={(event) => updateAsset(index, 'assetId', event.target.value)}
                                                required
                                                placeholder="Enter unique asset ID"
                                                className="w-full rounded-xl border border-gray-300 px-5 py-3 text-base outline-none transition-colors focus:border-[#010073]"
                                            />
                                        </label>

                                        <label className="space-y-2 text-lg font-medium text-gray-700">
                                            <span>Date Assigned</span>
                                            <input
                                                type="date"
                                                value={asset.dateAssigned}
                                                onChange={(event) => updateAsset(index, 'dateAssigned', event.target.value)}
                                                required
                                                className="w-full rounded-xl border border-gray-300 px-5 py-3 text-base outline-none transition-colors focus:border-[#010073]"
                                            />
                                        </label>

                                        <label className="space-y-2 text-lg font-medium text-gray-700">
                                            <span>Date Expires</span>
                                            <input
                                                type="date"
                                                value={asset.dateExpires}
                                                onChange={(event) => updateAsset(index, 'dateExpires', event.target.value)}
                                                className="w-full rounded-xl border border-gray-300 px-5 py-3 text-base outline-none transition-colors focus:border-[#010073]"
                                            />
                                        </label>
                                    </div>

                                    <label className="mt-6 block space-y-2 text-lg font-medium text-gray-700">
                                        <span>Description (Optional)</span>
                                        <textarea
                                            value={asset.description}
                                            onChange={(event) => updateAsset(index, 'description', event.target.value)}
                                            placeholder="Add warranty info, condition, specifications, or license notes"
                                            rows={3}
                                            className="w-full resize-none rounded-xl border border-gray-300 px-5 py-3 text-base outline-none transition-colors focus:border-[#010073]"
                                        />
                                    </label>
                                </div>
                            ))}
                        </div>
                    </section>

                    {message && (
                        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                            {message}
                        </p>
                    )}

                    <div className="grid gap-4 sm:grid-cols-2">
                        <button
                            type="button"
                            onClick={handleClose}
                            disabled={status === 'saving'}
                            className="rounded-xl border border-[#010073] px-6 py-4 text-lg font-semibold text-[#010073] transition-colors hover:bg-[#010073]/5 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={status === 'saving'}
                            className="flex items-center justify-center gap-2 rounded-xl bg-[#010073] px-6 py-4 text-lg font-semibold text-white transition-colors hover:bg-[#08005f] disabled:cursor-not-allowed disabled:opacity-70"
                        >
                            {status === 'saving' && <Loader2 className="h-5 w-5 animate-spin" />}
                            Assign {assignedCount} Asset{assignedCount === 1 ? '' : 's'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

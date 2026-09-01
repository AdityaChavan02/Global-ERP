import React, { useState } from "react";
import { X, Upload, CheckCircle2, Loader2 } from "lucide-react";
import { notify } from "./ui/notify";
import { uploadFile as uploadToStorage } from "../utils/supabaseStorage";

interface CandidateDocumentsModalProps {
  open: boolean;
  onClose: () => void;
  candidateId: string;
  onSubmit: (documents: { aadharUrl: string; panUrl: string; cancelledCheckUrl: string }) => Promise<void>;
  existingDocuments?: any;
  department?: string;
}

export default function CandidateDocumentsModal({
  open,
  onClose,
  candidateId,
  department,
  onSubmit,
  existingDocuments
}: CandidateDocumentsModalProps) {
  const [files, setFiles] = useState<{
    aadhar: File | null;
    pan: File | null;
    cancelledCheck: File | null;
  }>({
    aadhar: null,
    pan: null,
    cancelledCheck: null,
  });

  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, type: keyof typeof files) => {
    if (e.target.files && e.target.files[0]) {
      setFiles((prev) => ({ ...prev, [type]: e.target.files![0] }));
    }
  };

  const uploadFile = async (file: File, docType: string) => {
    const safeDept = department ? department.replace(/[^a-zA-Z0-9-]/g, '_') : 'General';
    const folderPath = `candidate-documents/${safeDept}/${candidateId}`;
    const result = await uploadToStorage(file, folderPath);
    return result.downloadURL;
  };

  const handleSubmit = async () => {
    if (!files.aadhar || !files.pan || !files.cancelledCheck) {
      notify.error("Please select all three required documents.");
      return;
    }

    setLoading(true);
    try {
      // Upload all to R2 storage
      const [aadharUrl, panUrl, cancelledCheckUrl] = await Promise.all([
        uploadFile(files.aadhar, "aadhar"),
        uploadFile(files.pan, "pan"),
        uploadFile(files.cancelledCheck, "cancelled_check"),
      ]);

      await onSubmit({
        aadharUrl,
        panUrl,
        cancelledCheckUrl
      });
      
      notify.success("Documents uploaded successfully!");
      onClose();
    } catch (err: any) {
      console.error(err);
      notify.error("Failed to upload documents: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/50">
          <div>
            <h2 className="text-xl font-bold text-foreground">Upload Documents</h2>
            <p className="text-sm text-muted-foreground mt-1">Please provide clear copies of your documents</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-muted-foreground/70 hover:text-foreground hover:bg-muted rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          
          <div className="space-y-2">
            <label className="block text-sm font-medium text-foreground">Aadhar Card *</label>
            <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-border border-dashed rounded-lg hover:bg-muted transition-colors">
              <div className="space-y-1 text-center">
                <Upload className="mx-auto h-12 w-12 text-muted-foreground/70" />
                <div className="flex text-sm text-muted-foreground justify-center">
                  <label className="relative cursor-pointer bg-card rounded-md font-medium text-primary hover:text-blue-800 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-primary">
                    <span>Upload a file</span>
                    <input type="file" className="sr-only" onChange={(e) => handleFileChange(e, 'aadhar')} accept=".pdf,image/*" />
                  </label>
                </div>
                <p className="text-xs text-muted-foreground">{files.aadhar ? files.aadhar.name : "PNG, JPG, PDF up to 10MB"}</p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-foreground">PAN Card *</label>
            <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-border border-dashed rounded-lg hover:bg-muted transition-colors">
              <div className="space-y-1 text-center">
                <Upload className="mx-auto h-12 w-12 text-muted-foreground/70" />
                <div className="flex text-sm text-muted-foreground justify-center">
                  <label className="relative cursor-pointer bg-card rounded-md font-medium text-primary hover:text-blue-800 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-primary">
                    <span>Upload a file</span>
                    <input type="file" className="sr-only" onChange={(e) => handleFileChange(e, 'pan')} accept=".pdf,image/*" />
                  </label>
                </div>
                <p className="text-xs text-muted-foreground">{files.pan ? files.pan.name : "PNG, JPG, PDF up to 10MB"}</p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-foreground">Cancelled Check *</label>
            <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-border border-dashed rounded-lg hover:bg-muted transition-colors">
              <div className="space-y-1 text-center">
                <Upload className="mx-auto h-12 w-12 text-muted-foreground/70" />
                <div className="flex text-sm text-muted-foreground justify-center">
                  <label className="relative cursor-pointer bg-card rounded-md font-medium text-primary hover:text-blue-800 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-primary">
                    <span>Upload a file</span>
                    <input type="file" className="sr-only" onChange={(e) => handleFileChange(e, 'cancelledCheck')} accept=".pdf,image/*" />
                  </label>
                </div>
                <p className="text-xs text-muted-foreground">{files.cancelledCheck ? files.cancelledCheck.name : "PNG, JPG, PDF up to 10MB"}</p>
              </div>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border bg-muted/50 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-foreground bg-card border border-border rounded-lg hover:bg-muted focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary"
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading || !files.aadhar || !files.pan || !files.cancelledCheck}
            className="flex items-center gap-2 px-6 py-2 text-sm font-medium text-primary-foreground bg-primary border border-transparent rounded-lg hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            {loading ? "Uploading..." : "Submit Documents"}
          </button>
        </div>
      </div>
    </div>
  );
}

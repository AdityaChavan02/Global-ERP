import React, { useState } from "react";
import { Upload, CheckCircle2, Loader2 } from "lucide-react";
import { notify } from "./ui/notify";
import { uploadFile as uploadToStorage } from "../utils/supabaseStorage";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Button } from "./ui/button";
import { Label } from "./ui/label";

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
      notify.error("Please choose all three documents to continue.");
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

  const uploadBox = (label: string, type: keyof typeof files) => (
    <div className="space-y-2">
      <Label className="text-label">{label}</Label>
      <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-border border-dashed rounded-card hover:bg-muted transition-colors">
        <div className="space-y-1 text-center">
          <Upload className="mx-auto h-12 w-12 text-muted-foreground/70" />
          <div className="flex text-body text-muted-foreground justify-center">
            <label className="relative cursor-pointer bg-card rounded-field font-medium text-primary hover:text-primary/80 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-primary">
              <span>Upload a file</span>
              <input type="file" className="sr-only" onChange={(e) => handleFileChange(e, type)} accept=".pdf,image/*" />
            </label>
          </div>
          <p className="text-caption text-muted-foreground">{files[type] ? files[type]!.name : "PNG, JPG, PDF up to 10MB"}</p>
        </div>
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-section">Upload Documents</DialogTitle>
          <p className="text-body text-muted-foreground mt-1">Please provide clear copies of your documents</p>
        </DialogHeader>

        <div className="space-y-6">
          {uploadBox("Aadhar Card *", "aadhar")}
          {uploadBox("PAN Card *", "pan")}
          {uploadBox("Cancelled Check *", "cancelledCheck")}
        </div>

        <DialogFooter className="gap-3 @md:gap-3">
          <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={loading || !files.aadhar || !files.pan || !files.cancelledCheck}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            {loading ? "Uploading..." : "Submit Documents"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

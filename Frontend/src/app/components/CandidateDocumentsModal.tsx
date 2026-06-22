import React, { useState } from "react";
import { X, Upload, CheckCircle2, Loader2 } from "lucide-react";
import { notify } from "./ui/notify";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { storage } from "../../config/firebase";
import { compressFile } from "../utils/zstdHelper";

interface CandidateDocumentsModalProps {
  open: boolean;
  onClose: () => void;
  candidateId: string;
  onSubmit: (documents: { aadharUrl: string; panUrl: string; medicalInsuranceUrl: string }) => Promise<void>;
  existingDocuments?: any;
}

export default function CandidateDocumentsModal({
  open,
  onClose,
  candidateId,
  onSubmit,
  existingDocuments
}: CandidateDocumentsModalProps) {
  const [files, setFiles] = useState<{
    aadhar: File | null;
    pan: File | null;
    medicalInsurance: File | null;
  }>({
    aadhar: null,
    pan: null,
    medicalInsurance: null,
  });

  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, type: keyof typeof files) => {
    if (e.target.files && e.target.files[0]) {
      setFiles((prev) => ({ ...prev, [type]: e.target.files![0] }));
    }
  };

  const uploadFile = async (file: File, docType: string) => {
    // using storage from firebase
    const compressedFile = await compressFile(file);
    const storageRef = ref(storage, `candidate-documents/${candidateId}/${docType}_${compressedFile.name}`);
    const snapshot = await uploadBytes(storageRef, compressedFile);
    const url = await getDownloadURL(snapshot.ref);
    return url;
  };

  const handleSubmit = async () => {
    if (!files.aadhar || !files.pan || !files.medicalInsurance) {
      notify.error("Please select all three required documents.");
      return;
    }

    setLoading(true);
    try {
      // Upload all to firebase
      const [aadharUrl, panUrl, medicalInsuranceUrl] = await Promise.all([
        uploadFile(files.aadhar, "aadhar"),
        uploadFile(files.pan, "pan"),
        uploadFile(files.medicalInsurance, "medical_insurance"),
      ]);

      await onSubmit({
        aadharUrl,
        panUrl,
        medicalInsuranceUrl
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
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/50">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Upload Documents</h2>
            <p className="text-sm text-gray-500 mt-1">Please provide clear copies of your documents</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">Aadhar Card *</label>
            <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-gray-300 border-dashed rounded-lg hover:bg-gray-50 transition-colors">
              <div className="space-y-1 text-center">
                <Upload className="mx-auto h-12 w-12 text-gray-400" />
                <div className="flex text-sm text-gray-600 justify-center">
                  <label className="relative cursor-pointer bg-white rounded-md font-medium text-[#010073] hover:text-blue-800 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-[#010073]">
                    <span>Upload a file</span>
                    <input type="file" className="sr-only" onChange={(e) => handleFileChange(e, 'aadhar')} accept=".pdf,image/*" />
                  </label>
                </div>
                <p className="text-xs text-gray-500">{files.aadhar ? files.aadhar.name : "PNG, JPG, PDF up to 10MB"}</p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">PAN Card *</label>
            <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-gray-300 border-dashed rounded-lg hover:bg-gray-50 transition-colors">
              <div className="space-y-1 text-center">
                <Upload className="mx-auto h-12 w-12 text-gray-400" />
                <div className="flex text-sm text-gray-600 justify-center">
                  <label className="relative cursor-pointer bg-white rounded-md font-medium text-[#010073] hover:text-blue-800 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-[#010073]">
                    <span>Upload a file</span>
                    <input type="file" className="sr-only" onChange={(e) => handleFileChange(e, 'pan')} accept=".pdf,image/*" />
                  </label>
                </div>
                <p className="text-xs text-gray-500">{files.pan ? files.pan.name : "PNG, JPG, PDF up to 10MB"}</p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">Medical Insurance *</label>
            <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-gray-300 border-dashed rounded-lg hover:bg-gray-50 transition-colors">
              <div className="space-y-1 text-center">
                <Upload className="mx-auto h-12 w-12 text-gray-400" />
                <div className="flex text-sm text-gray-600 justify-center">
                  <label className="relative cursor-pointer bg-white rounded-md font-medium text-[#010073] hover:text-blue-800 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-[#010073]">
                    <span>Upload a file</span>
                    <input type="file" className="sr-only" onChange={(e) => handleFileChange(e, 'medicalInsurance')} accept=".pdf,image/*" />
                  </label>
                </div>
                <p className="text-xs text-gray-500">{files.medicalInsurance ? files.medicalInsurance.name : "PNG, JPG, PDF up to 10MB"}</p>
              </div>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/50 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#010073]"
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading || !files.aadhar || !files.pan || !files.medicalInsurance}
            className="flex items-center gap-2 px-6 py-2 text-sm font-medium text-white bg-[#010073] border border-transparent rounded-lg hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#010073] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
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

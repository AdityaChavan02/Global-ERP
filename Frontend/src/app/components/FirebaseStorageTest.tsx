import { useState } from 'react';
import { uploadPDF, uploadImage, uploadFile as uploadFileToR2, listFiles as getAllFiles } from '@/app/utils/supabaseStorage';
import { Button } from './ui/button';

/**
 * Cloudflare R2 Storage Test Component
 * Use this to test PDF and image uploads to R2
 */
function R2StorageTest() {
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [uploadedFile, setUploadedFile] = useState<any>(null);
    const [allFiles, setAllFiles] = useState<any[]>([]);

    const handlePDFUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setUploading(true);
        setProgress(0);
        try {
            const result = await uploadPDF(file, (prog) => {
                setProgress(prog);
            });
            setUploadedFile(result);
            alert('✅ PDF uploaded successfully!');
            console.log('Upload result:', result);
        } catch (error: any) {
            console.error('Upload failed:', error);
            alert('❌ Upload failed: ' + error.message);
        } finally {
            setUploading(false);
            setProgress(0);
        }
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setUploading(true);
        setProgress(0);
        try {
            const result = await uploadImage(file, (prog) => {
                setProgress(prog);
            });
            setUploadedFile(result);
            alert('✅ Image uploaded successfully!');
            console.log('Upload result:', result);
        } catch (error: any) {
            console.error('Upload failed:', error);
            alert('❌ Upload failed: ' + error.message);
        } finally {
            setUploading(false);
            setProgress(0);
        }
    };

    const handleAnyFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setUploading(true);
        setProgress(0);
        try {
            const result = await uploadFileToR2(file, 'documents', (prog) => {
                setProgress(prog);
            });
            setUploadedFile(result);
            alert('✅ File uploaded successfully!');
            console.log('Upload result:', result);
        } catch (error: any) {
            console.error('Upload failed:', error);
            alert('❌ Upload failed: ' + error.message);
        } finally {
            setUploading(false);
            setProgress(0);
        }
    };

    const handleGetAllFiles = async () => {
        try {
            const files = await getAllFiles();
            setAllFiles(files);
            console.log('All files:', files);
        } catch (error: any) {
            console.error('Failed to get files:', error);
            alert('❌ Failed to get files: ' + error.message);
        }
    };

    return (
        <div className="p-6 max-w-4xl mx-auto bg-card rounded-lg shadow-lg">
            <h2 className="text-page-title font-bold mb-6 text-foreground">
                ⚡ Cloudflare R2 Document Storage Test
            </h2>

            {/* Upload Section */}
            <div className="grid grid-cols-1 @lg:grid-cols-3 gap-4 mb-6">
                {/* PDF Upload */}
                <div className="border rounded-lg p-4 bg-red-50">
                    <h3 className="font-semibold mb-2 text-red-700">📄 Upload PDF</h3>
                    <input
                        type="file"
                        accept=".pdf"
                        onChange={handlePDFUpload}
                        disabled={uploading}
                        className="text-body w-full"
                    />
                </div>

                {/* Image Upload */}
                <div className="border rounded-lg p-4 bg-blue-50">
                    <h3 className="font-semibold mb-2 text-blue-700">🖼️ Upload Image</h3>
                    <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        disabled={uploading}
                        className="text-body w-full"
                    />
                </div>

                {/* Any File Upload */}
                <div className="border rounded-lg p-4 bg-green-50">
                    <h3 className="font-semibold mb-2 text-green-700">📁 Upload Any File</h3>
                    <input
                        type="file"
                        onChange={handleAnyFileUpload}
                        disabled={uploading}
                        className="text-body w-full"
                    />
                </div>
            </div>

            {/* Progress Bar */}
            {uploading && (
                <div className="mb-6">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-body font-medium text-foreground">Uploading to R2...</span>
                        <span className="text-body font-medium text-foreground">{progress.toFixed(0)}%</span>
                    </div>
                    <div className="w-full bg-secondary rounded-full h-4">
                        <div
                            className="bg-blue-600 h-4 rounded-full transition-all duration-300"
                            style={{ width: `${progress}%` }}
                        />
                    </div>
                </div>
            )}

            {/* Upload Result */}
            {uploadedFile && (
                <div className="mb-6 p-4 border rounded-lg bg-green-50 border-green-200">
                    <h3 className="font-semibold mb-2 text-green-800">✅ Upload Successful!</h3>
                    <div className="space-y-2 text-body">
                        <p><strong>File:</strong> {uploadedFile.metadata.filename}</p>
                        <p><strong>Size:</strong> {(uploadedFile.metadata.size / 1024).toFixed(2)} KB</p>
                        <p><strong>Type:</strong> {uploadedFile.metadata.type}</p>
                        <p><strong>Document ID:</strong> {uploadedFile.docId}</p>
                        <div className="mt-3">
                            <a
                                href={uploadedFile.downloadURL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 hover:underline"
                            >
                                🔗 View/Download File
                            </a>
                        </div>
                    </div>
                </div>
            )}

            {/* Get All Files Button */}
            <div className="mb-6">
                <Button onClick={handleGetAllFiles} className="w-full">
                    📋 Get All Files from R2
                </Button>
            </div>

            {/* All Files List */}
            {allFiles.length > 0 && (
                <div className="border rounded-lg p-4 bg-muted">
                    <h3 className="font-semibold mb-3 text-foreground">📚 All Files ({allFiles.length})</h3>
                    <div className="space-y-2 max-h-96 overflow-y-auto">
                        {allFiles.map((file: any) => (
                            <div key={file.id} className="p-3 bg-card border rounded hover:shadow-md transition-shadow">
                                <div className="flex items-center justify-between">
                                    <div className="flex-1">
                                        <p className="font-medium text-body">{file.filename}</p>
                                        <p className="text-caption text-muted-foreground">
                                            {file.folder} • {(file.size / 1024).toFixed(2)} KB • {new Date(file.uploadedAt).toLocaleString("en-GB")}
                                        </p>
                                    </div>
                                    <a
                                        href={file.downloadURL}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="ml-4 text-blue-600 hover:underline text-body"
                                    >
                                        View
                                    </a>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Instructions */}
            <div className="mt-6 p-4 border rounded-lg bg-blue-50 border-blue-200">
                <h3 className="font-semibold mb-2 text-blue-800">📝 Instructions:</h3>
                <ol className="text-body space-y-1 text-blue-900">
                    <li>1. Make sure the backend is running and R2 credentials are configured in <code className="bg-blue-100 px-1 rounded">.env</code></li>
                    <li>2. Select a file using one of the upload buttons above</li>
                    <li>3. Watch the progress bar while uploading</li>
                    <li>4. View the uploaded file details and download link</li>
                    <li>5. Click "Get All Files" to see all uploaded files in R2</li>
                    <li>6. Check your <a href="https://dash.cloudflare.com" target="_blank" className="text-blue-600 hover:underline">Cloudflare R2 Dashboard</a> to browse files visually</li>
                </ol>
            </div>
        </div>
    );
}

export default R2StorageTest;

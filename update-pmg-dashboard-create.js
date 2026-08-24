const fs = require('fs');
const path = require('path');
const file = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', 'PMGDashboard.tsx');
let content = fs.readFileSync(file, 'utf8');

// We need to inject the file upload state and logic.
const stateInject = `
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  // --- New AI Upload State ---
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [analyzingFile, setAnalyzingFile] = useState(false);
  const [clientScopeItems, setClientScopeItems] = useState<string[]>([]);
  
  const handleFileAnalysis = async () => {
    if (!uploadFile) return;
    setAnalyzingFile(true);
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      const res = await fetch('/api/pmg/projects/analyze-file', {
        method: 'POST',
        body: formData,
        credentials: 'same-origin'
      });
      const data = await res.json();
      if (data.success && data.data) {
        if (data.data.projectName) setNewProjectName(data.data.projectName);
        if (data.data.client) setNewProjectClient(data.data.client);
        if (data.data.totalProjectCost) setNewProjectCost(data.data.totalProjectCost.toString());
        if (data.data.itemsToConsider) setClientScopeItems(data.data.itemsToConsider);
        alert('File analyzed successfully! Fields have been auto-populated.');
      } else {
        alert('Analysis failed: ' + (data.error || 'Unknown error'));
      }
    } catch (err) {
      console.error(err);
      alert('Error analyzing file.');
    } finally {
      setAnalyzingFile(false);
    }
  };
`;

content = content.replace(/const \[isCreateModalOpen, setIsCreateModalOpen\] = useState\(false\);\n\s*const \[newProjectName, setNewProjectName\] = useState\(""\);/, stateInject);

// Now update the JSX of the modal
const jsxReplacement = `{/* 🚀 CREATE PROJECT MODAL 🚀 */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-gradient-to-r from-[#010073] to-[#010073]/90 px-8 py-6 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-black text-white">Create New Project</h3>
                <p className="text-blue-100 text-sm mt-1">Initialize tracking across all departments</p>
              </div>
              <button onClick={() => setIsCreateModalOpen(false)} className="text-white/60 hover:text-white transition-colors bg-white/10 hover:bg-white/20 p-2 rounded-full">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="p-8 space-y-6">
              {/* File Upload Section */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3">
                <h4 className="text-sm font-bold text-slate-700 flex items-center gap-2"><Sparkles className="w-4 h-4 text-blue-600"/> AI Project Import (Optional)</h4>
                <p className="text-xs text-slate-500">Upload a project brief, proposal, or client scope (PDF, Word, Excel, PPT) to automatically extract details.</p>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <input type="file" onChange={(e) => setUploadFile(e.target.files?.[0] || null)} className="text-sm file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"/>
                  <button type="button" onClick={handleFileAnalysis} disabled={!uploadFile || analyzingFile} className="px-4 py-2 bg-blue-600 text-white text-sm font-bold rounded-lg disabled:opacity-50">
                    {analyzingFile ? 'Analyzing...' : 'Extract Data'}
                  </button>
                </div>
              </div>

              {clientScopeItems.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <h4 className="text-sm font-bold text-amber-800 mb-2">Extracted Client Scope / Key Considerations:</h4>
                  <ul className="list-disc pl-5 text-xs text-amber-900 space-y-1">
                    {clientScopeItems.map((item, idx) => <li key={idx}>{item}</li>)}
                  </ul>
                </div>
              )}

              <div className="space-y-4">`;

content = content.replace(/\{\/\* 🚀 CREATE PROJECT MODAL 🚀 \*\/\}[\s\S]*?(?=<div className="space-y-4">)/, jsxReplacement);

fs.writeFileSync(file, content);
console.log("Updated PMGDashboard create modal");

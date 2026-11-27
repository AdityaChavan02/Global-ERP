import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Plus, Trash2, ArrowLeft, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { useFormNavigation } from '../hooks/useFormNavigation';

interface ITAsset {
  assetName: string;
  serialNumber: string;
  modelName: string;
  assetId: string;
  dateAssigned: string;
  dateExpires: string;
  description: string;
  software?: {
    msOffice?: { selected: boolean; productKey: string; expiryDate: string };
    zwcad?: { selected: boolean; productKey: string; expiryDate: string };
    msp?: { selected: boolean; productKey: string; expiryDate: string };
    revit?: { selected: boolean; productKey: string; expiryDate: string };
    [key: string]: any;
  };
}

interface GeneralAsset {
  assetType: string;
  assetName: string;
  modelName: string;
  assetId: string;
  dateAssigned: string;
  dateExpires: string;
  maintenanceDate: string;
  description: string;
}

const initialItAssetData = {
  employeeId: '',
  employeeName: '',
  assets: [] as ITAsset[]
};

const initialGeneralAssetData = {
  vendorName: '',
  vendorPhone: '',
  vendorAddress: '',
  assets: [] as GeneralAsset[]
};

type EmpLookupStatus = 'idle' | 'loading' | 'found' | 'not_found' | 'error';

export default function AssetManagementForm() {
  const containerRef = useRef<HTMLFormElement>(null);
  useFormNavigation(containerRef);
  const navigate = useNavigate();
  const [assetFormTab, setAssetFormTab] = useState<"Vendor Appliance" | "Asset Issuance">("Asset Issuance");
  const [itAssetFormData, setItAssetFormData] = useState(initialItAssetData);
  const [generalAssetFormData, setGeneralAssetFormData] = useState(initialGeneralAssetData);
  const [empLookup, setEmpLookup] = useState<{ status: EmpLookupStatus; message: string }>({
    status: 'idle',
    message: '',
  });

  // Debounced employee lookup - fires 500ms after user stops typing
  const lookupEmployee = useCallback(
    (() => {
      let timer: ReturnType<typeof setTimeout>;
      return (empNo: string) => {
        clearTimeout(timer);
        if (!empNo.trim()) {
          setEmpLookup({ status: 'idle', message: '' });
          setItAssetFormData(prev => ({ ...prev, employeeName: '' }));
          return;
        }
        setEmpLookup({ status: 'loading', message: 'Looking up employee...' });
        timer = setTimeout(async () => {
          try {
            const res = await fetch(`/api/employee/${encodeURIComponent(empNo.trim())}`);
            if (res.ok) {
              const data = await res.json();
              const emp = data?.data || data;
              const name = emp?.name || emp?.employeeName || emp?.EMPNAME || '';
              if (name) {
                setItAssetFormData(prev => ({ ...prev, employeeName: name }));
                setEmpLookup({ status: 'found', message: `Found: ${name}` });
              } else {
                setItAssetFormData(prev => ({ ...prev, employeeName: '' }));
                setEmpLookup({ status: 'not_found', message: 'Employee not found in master records' });
              }
            } else {
              setItAssetFormData(prev => ({ ...prev, employeeName: '' }));
              setEmpLookup({ status: 'not_found', message: 'Employee not found in master records' });
            }
          } catch {
            setItAssetFormData(prev => ({ ...prev, employeeName: '' }));
            setEmpLookup({ status: 'error', message: 'Network error. Please try again.' });
          }
        }, 500);
      };
    })(),
    []
  );

  const goBack = () => {
    navigate('/admin-dashboard?tab=assets', { replace: true });
  };

  return (
    <div className="min-h-screen bg-muted">
      {/* ════════ ASSET MANAGEMENT FORM ════════ */}
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[100] flex items-center justify-start p-4 md:pl-16 lg:pl-24 overflow-y-auto transition-opacity" onClick={goBack}>
        <div className="bg-card rounded-2xl shadow-2xl w-full max-w-5xl my-auto p-8 border border-border transform transition-all duration-300" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <button onClick={goBack} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-muted text-muted-foreground transition-colors" title="Back">
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h2 className="text-lg font-semibold text-primary">Asset Management Form</h2>
            </div>
            <button onClick={goBack} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-muted text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
          </div>

          <div className="flex gap-2 mb-5">
            <button
              type="button"
              onClick={() => setAssetFormTab("Vendor Appliance")}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors border ${assetFormTab === "Vendor Appliance" ? "bg-primary text-primary-foreground border-primary" : "bg-card text-foreground border-border hover:bg-muted"}`}
            >
              Vendor Appliance
            </button>
            <button
              type="button"
              onClick={() => setAssetFormTab("Asset Issuance")}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors border ${assetFormTab === "Asset Issuance" ? "bg-brand-2 text-primary-foreground border-brand-2" : "bg-card text-foreground border-border hover:bg-muted"}`}
            >
              Asset Issuance
            </button>
          </div>

          <form ref={containerRef} onSubmit={async (e) => {
            e.preventDefault();
            try {
              if (assetFormTab === "Asset Issuance") {
                const payload = {
                  employeeId: itAssetFormData.employeeId,
                  employeeName: itAssetFormData.employeeName,
                  employeeEmail: "N/A", // Backend requires this field
                  status: "Active",
                  assets: itAssetFormData.assets.map(asset => ({
                    assetId: asset.assetId,
                    assetName: asset.assetName,
                    assetType: "IT Asset",
                    serialNumber: asset.serialNumber || "",
                    modelName: asset.modelName || "",
                    dateAssigned: asset.dateAssigned ? new Date(asset.dateAssigned).toISOString() : new Date().toISOString(),

                    dateExpires: asset.dateExpires ? new Date(asset.dateExpires).toISOString() : null,
                    warrantyDate: asset.dateExpires ? new Date(asset.dateExpires).toISOString() : null,
                    description: asset.description || "",
                    condition: "Good",
                    software: asset.software || null,
                    notes: asset.software ? JSON.stringify(asset.software) : ""
                  }))
                };

                const res = await fetch("/api/assets/assignments", { credentials: "same-origin",
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(payload)
                });

                if (!res.ok) {
                  const text = await res.text();
                  throw new Error(`Server returned ${res.status}: ${text}`);
                }
              } else {
                const payload = {
                  vendorName: generalAssetFormData.vendorName || "General Vendor",
                  vendorPhone: generalAssetFormData.vendorPhone || "",
                  vendorAddress: generalAssetFormData.vendorAddress || "",
                  status: "Active",
                  assets: generalAssetFormData.assets.map(asset => ({
                    assetType: asset.assetType || "General Asset",
                    assetName: asset.assetName,
                    serialNumber: asset.modelName || "",
                    assetId: asset.assetId,
                    dateAssigned: asset.dateAssigned ? new Date(asset.dateAssigned).toISOString() : new Date().toISOString(),
                    dateExpires: asset.dateExpires ? new Date(asset.dateExpires).toISOString() : null,
                    maintenanceDate: asset.maintenanceDate ? new Date(asset.maintenanceDate).toISOString() : null,
                    description: asset.description || "",
                  }))
                };

                const res = await fetch("/api/assets/vendor-assets", { credentials: "same-origin",
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(payload)
                });

                if (!res.ok) {
                  const text = await res.text();
                  throw new Error(`Server returned ${res.status}: ${text}`);
                }
              }
                
              alert("Form submitted and saved to database successfully!");
              goBack();
              setItAssetFormData(initialItAssetData);
              setGeneralAssetFormData(initialGeneralAssetData);
            } catch (err) {
                console.error("Failed to submit form to database:", err);
                alert("Failed to submit form! Please check console.");
            }
          }} className="space-y-4">

            {assetFormTab === "Asset Issuance" && (
              <>
                {/* Employee Details Section */}
                <div className="bg-muted border border-border rounded-lg p-4 space-y-4">
                  <h3 className="text-sm font-semibold text-primary mb-3">Employee Details</h3>
                  <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1.5">Employee No.</label>
                      <div className="relative">
                        <input
                          type="text"
                          required
                          value={itAssetFormData.employeeId}
                          onChange={(e) => {
                            const val = e.target.value;
                            setItAssetFormData(prev => ({ ...prev, employeeId: val }));
                            lookupEmployee(val);
                          }}
                          className={`w-full px-3 py-2 pr-9 border rounded-lg focus:outline-none focus:ring-2 focus:border-transparent text-sm transition-colors ${
                            empLookup.status === 'found'
                              ? 'border-green-400 focus:ring-green-400'
                              : empLookup.status === 'not_found' || empLookup.status === 'error'
                              ? 'border-red-400 focus:ring-red-400'
                              : 'border-border focus:ring-primary'
                          }`}
                          placeholder="e.g. EMP-001"
                        />
                        {empLookup.status === 'loading' && (
                          <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70 animate-spin" />
                        )}
                        {empLookup.status === 'found' && (
                          <CheckCircle2 className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-green-500" />
                        )}
                        {(empLookup.status === 'not_found' || empLookup.status === 'error') && (
                          <AlertCircle className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-red-500" />
                        )}
                      </div>
                      {empLookup.status !== 'idle' && empLookup.status !== 'loading' && (
                        <p className={`mt-1 text-xs font-medium ${
                          empLookup.status === 'found' ? 'text-green-600' : 'text-red-500'
                        }`}>
                          {empLookup.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1.5">Employee Name <span className="text-xs text-muted-foreground/70">(auto-filled)</span></label>
                      <input
                        type="text"
                        readOnly
                        value={itAssetFormData.employeeName}
                        className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-muted text-muted-foreground cursor-not-allowed"
                        placeholder="Will auto-fill when Employee No. is found"
                      />
                    </div>
                  </div>
                </div>

                {/* IT Assets Section */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-primary">IT Assets to Assign</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setItAssetFormData({
                          ...itAssetFormData,
                          assets: [...itAssetFormData.assets, { assetName: "", serialNumber: "", modelName: "", assetId: "", dateAssigned: "", dateExpires: "", description: "", software: { msOffice: { selected: false, productKey: "", expiryDate: "" }, zwcad: { selected: false, productKey: "", expiryDate: "" }, msp: { selected: false, productKey: "", expiryDate: "" }, revit: { selected: false, productKey: "", expiryDate: "" } } }]
                        });
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-primary-foreground transition-colors hover:opacity-90"
                      style={{ backgroundColor: "#0dc74b" }}
                    >
                      <Plus className="w-4 h-4" />
                      Add Asset
                    </button>
                  </div>

                  <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2">
                    {itAssetFormData.assets.map((asset, index) => (
                      <div key={index} className="bg-card border border-border hover:border-primary/90/40 transition-all duration-300 rounded-lg p-4 relative shadow-sm hover:shadow-md">
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">IT Asset {index + 1}</span>
                          {itAssetFormData.assets.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setItAssetFormData({
                                  ...itAssetFormData,
                                  assets: itAssetFormData.assets.filter((_, i) => i !== index)
                                });
                              }}
                              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-red-50 text-red-500 transition-colors"
                              title="Remove this asset"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-foreground mb-1.5">Asset Name</label>
                            <select
                              required
                              value={asset.assetName}
                              onChange={(e) => {
                                const updatedAssets = [...itAssetFormData.assets];
                                updatedAssets[index].assetName = e.target.value;
                                setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                              }}
                              className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm bg-card"
                            >
                              <option value="">Select an asset</option>
                              <option value="Laptop">Laptop</option>
                              <option value="Desktop">Desktop</option>
                              <option value="Mouse">Mouse</option>
                              <option value="Keyboard">Keyboard</option>
                              <option value="Monitor">Monitor</option>
                              <option value="Printer">Printer</option>
                              <option value="Scanner">Scanner</option>
                              <option value="Mobile">Mobile</option>
                              <option value="Tablet">Tablet</option>
                              <option value="Docking Station">Docking Station</option>
                              <option value="Headset">Headset</option>
                              <option value="UPS">UPS</option>
                              <option value="Network Switch">Network Switch</option>
                              <option value="Router">Router</option>
                              <option value="Server">Server</option>
                              <option value="External HDD">External HDD</option>
                              <option value="Pendrive">Pendrive</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-foreground mb-1.5">Serial Number</label>
                            <input
                              type="text"
                              required
                              value={asset.serialNumber}
                              onChange={(e) => {
                                const updatedAssets = [...itAssetFormData.assets];
                                updatedAssets[index].serialNumber = e.target.value;
                                setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                              }}
                              className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm placeholder:text-muted-foreground"
                              placeholder="Enter serial number"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-foreground mb-1.5">Model Name (Optional)</label>
                            <input
                              type="text"
                              value={asset.modelName}
                              onChange={(e) => {
                                const updatedAssets = [...itAssetFormData.assets];
                                updatedAssets[index].modelName = e.target.value;
                                setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                              }}
                              className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm placeholder:text-muted-foreground"
                              placeholder="e.g. Dell Latitude 5420, HP ProBook"
                            />
                          </div>
                        </div>

                        {asset.assetName === "Laptop" && (
                          <div className="mt-4 p-4 border border-amber-200 bg-amber-50 rounded-lg">
                            <h4 className="text-sm font-semibold text-foreground mb-3">Software Requirements</h4>
                            <div className="grid grid-cols-1 gap-4">
                              {[
                                { key: 'msOffice', label: 'MS Office' },
                                { key: 'zwcad', label: 'ZWCAD' },
                                { key: 'msp', label: 'MSP' },
                                { key: 'revit', label: 'Revit' }
                              ].map((sw) => (
                                <div key={sw.key} className="flex flex-col gap-2">
                                  <label className="flex items-center gap-2 text-sm text-foreground font-medium cursor-pointer w-max">
                                    <input
                                      type="checkbox"
                                      checked={asset.software?.[sw.key]?.selected || false}
                                      onChange={(e) => {
                                        const updatedAssets = [...itAssetFormData.assets];
                                        if (!updatedAssets[index].software) {
                                          updatedAssets[index].software = { msOffice: { selected: false, productKey: "", expiryDate: "" }, zwcad: { selected: false, productKey: "", expiryDate: "" }, msp: { selected: false, productKey: "", expiryDate: "" }, revit: { selected: false, productKey: "", expiryDate: "" } };
                                        }
                                        updatedAssets[index].software![sw.key].selected = e.target.checked;
                                        setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                      }}
                                      className="w-4 h-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
                                    />
                                    {sw.label}
                                  </label>
                                  {asset.software?.[sw.key]?.selected && (
                                    <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4 ml-6">
                                      <input
                                        type="text"
                                        placeholder="Product Key"
                                        value={asset.software[sw.key].productKey}
                                        onChange={(e) => {
                                          const updatedAssets = [...itAssetFormData.assets];
                                          updatedAssets[index].software![sw.key].productKey = e.target.value;
                                          setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                        }}
                                        className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm bg-card"
                                      />
                                      <input
                                        type="date"
                                        value={asset.software[sw.key].expiryDate}
                                        onChange={(e) => {
                                          const updatedAssets = [...itAssetFormData.assets];
                                          updatedAssets[index].software![sw.key].expiryDate = e.target.value;
                                          setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                        }}
                                        className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm bg-card"
                                      />
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4 mt-4">
                          <div>
                            <label className="block text-sm font-medium text-foreground mb-1.5">Asset ID</label>
                            <input
                              type="text"
                              required
                              value={asset.assetId}
                              onChange={(e) => {
                                const updatedAssets = [...itAssetFormData.assets];
                                updatedAssets[index].assetId = e.target.value;
                                setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                              }}
                              className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
                              placeholder="Enter unique asset ID"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-foreground mb-1.5">Date Assigned</label>
                            <input
                              type="date"
                              required
                              value={asset.dateAssigned}
                              onChange={(e) => {
                                const updatedAssets = [...itAssetFormData.assets];
                                updatedAssets[index].dateAssigned = e.target.value;
                                setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                              }}
                              className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-foreground mb-1.5">Warranty Date</label>
                            <input
                              type="date"
                              required
                              value={asset.dateExpires}
                              onChange={(e) => {
                                const updatedAssets = [...itAssetFormData.assets];
                                updatedAssets[index].dateExpires = e.target.value;
                                setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                              }}
                              className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
                            />
                          </div>
                        </div>
                        <div className="mt-4">
                          <label className="block text-sm font-medium text-foreground mb-1.5">Description (Optional)</label>
                          <textarea
                            value={asset.description}
                            onChange={(e) => {
                              const updatedAssets = [...itAssetFormData.assets];
                              updatedAssets[index].description = e.target.value;
                              setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                            }}
                            rows={3}
                            className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm resize-none"
                            placeholder="Add any additional notes about this asset"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {assetFormTab === "Vendor Appliance" && (
              <>
                {/* Vendor Details Section */}
                <div className="bg-muted border border-border rounded-lg p-4 space-y-4">
                  <h3 className="text-sm font-semibold text-primary mb-3">Vendor Details</h3>
                  <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1.5">Vendor Name</label>
                      <input
                        type="text"
                        value={generalAssetFormData.vendorName}
                        onChange={(e) => setGeneralAssetFormData({ ...generalAssetFormData, vendorName: e.target.value })}
                        className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
                        placeholder="Enter vendor name"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1.5">Vendor Phone</label>
                      <input
                        type="text"
                        value={generalAssetFormData.vendorPhone}
                        onChange={(e) => setGeneralAssetFormData({ ...generalAssetFormData, vendorPhone: e.target.value })}
                        className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
                        placeholder="Enter vendor phone"
                      />
                    </div>
                    <div className="@lg:col-span-2">
                      <label className="block text-sm font-medium text-foreground mb-1.5">Vendor Address</label>
                      <textarea
                        value={generalAssetFormData.vendorAddress}
                        onChange={(e) => setGeneralAssetFormData({ ...generalAssetFormData, vendorAddress: e.target.value })}
                        rows={3}
                        className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm resize-none placeholder:text-muted-foreground"
                        placeholder="Enter vendor office address..."
                      />
                    </div>
                  </div>
                </div>

                {/* General Assets Section */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-primary">Appliance Details</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setGeneralAssetFormData({
                          ...generalAssetFormData,
                          assets: [...generalAssetFormData.assets, { assetType: "", assetName: "", modelName: "", assetId: "", dateAssigned: "", dateExpires: "", maintenanceDate: "", description: "" }]
                        });
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-primary-foreground transition-colors hover:opacity-90"
                      style={{ backgroundColor: "#0dc74b" }}
                    >
                      <Plus className="w-4 h-4" />
                      Add Asset
                    </button>
                  </div>

                  <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2">
                    {generalAssetFormData.assets.map((asset, index) => (
                      <div key={index} className="bg-card border border-border hover:border-brand-2/90/40 transition-all duration-300 rounded-lg p-4 relative shadow-sm hover:shadow-md">
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Asset {index + 1}</span>
                          {generalAssetFormData.assets.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setGeneralAssetFormData({
                                  ...generalAssetFormData,
                                  assets: generalAssetFormData.assets.filter((_, i) => i !== index)
                                });
                              }}
                              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-red-50 text-red-500 transition-colors"
                              title="Remove this asset"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <div className="mb-4">
                          <label className="block text-sm font-medium text-foreground mb-1.5">Asset Type</label>
                          <select
                            required
                            value={asset.assetType}
                            onChange={(e) => {
                              const updatedAssets = [...generalAssetFormData.assets];
                              updatedAssets[index].assetType = e.target.value;
                              setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                            }}
                            className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm bg-card"
                          >
                            <option value="">Select Asset Type</option>
                            <option value="Appliance">Appliance</option>
                            <option value="Office Appliance">Office Appliance</option>
                            <option value="Office Equipment">Office Equipment</option>
                            <option value="Pantry Appliance">Pantry Appliance</option>
                            <option value="Electrical Appliance">Electrical Appliance</option>
                            <option value="Furniture">Furniture</option>
                            <option value="Electronics">Electronics</option>
                            <option value="IT Peripheral">IT Peripheral</option>
                            <option value="Machinery">Machinery</option>
                            <option value="Vehicle">Vehicle</option>
                            <option value="Safety Equipment">Safety Equipment</option>
                            <option value="Storage Equipment">Storage Equipment</option>
                            <option value="HVAC">HVAC</option>
                            <option value="Generator">Generator</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>

                        <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-foreground mb-1.5">Asset Name</label>
                            <input
                              type="text"
                              required
                              value={asset.assetName}
                              onChange={(e) => {
                                const updatedAssets = [...generalAssetFormData.assets];
                                updatedAssets[index].assetName = e.target.value;
                                setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                              }}
                              className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
                              placeholder="Enter asset name"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-foreground mb-1.5">Model Name (Optional)</label>
                            <input
                              type="text"
                              value={asset.modelName}
                              onChange={(e) => {
                                const updatedAssets = [...generalAssetFormData.assets];
                                updatedAssets[index].modelName = e.target.value;
                                setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                              }}
                              className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm placeholder:text-muted-foreground"
                              placeholder="e.g. Godrej AC, Samsung Fridge"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4 mt-4">
                          <div>
                            <label className="block text-sm font-medium text-foreground mb-1.5">Asset ID</label>
                            <input
                              type="text"
                              required
                              value={asset.assetId}
                              onChange={(e) => {
                                const updatedAssets = [...generalAssetFormData.assets];
                                updatedAssets[index].assetId = e.target.value;
                                setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                              }}
                              className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
                              placeholder="Enter unique asset ID"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-foreground mb-1.5">Date Assigned</label>
                            <input
                              type="date"
                              required
                              value={asset.dateAssigned}
                              onChange={(e) => {
                                const updatedAssets = [...generalAssetFormData.assets];
                                updatedAssets[index].dateAssigned = e.target.value;
                                setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                              }}
                              className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-foreground mb-1.5">Warranty Date</label>
                            <input
                              type="date"
                              required
                              value={asset.dateExpires}
                              onChange={(e) => {
                                const updatedAssets = [...generalAssetFormData.assets];
                                updatedAssets[index].dateExpires = e.target.value;
                                setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                              }}
                              className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-foreground mb-1.5">Maintenance Date</label>
                            <input
                              type="date"
                              value={asset.maintenanceDate}
                              onChange={(e) => {
                                const updatedAssets = [...generalAssetFormData.assets];
                                updatedAssets[index].maintenanceDate = e.target.value;
                                setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                              }}
                              className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
                            />
                          </div>
                        </div>
                        <div className="mt-4">
                          <label className="block text-sm font-medium text-foreground mb-1.5">Description (Optional)</label>
                          <textarea
                            value={asset.description}
                            onChange={(e) => {
                              const updatedAssets = [...generalAssetFormData.assets];
                              updatedAssets[index].description = e.target.value;
                              setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                            }}
                            rows={3}
                            className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm resize-none"
                            placeholder="Add any additional notes about this asset"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={goBack}
                className="flex-1 px-4 py-2.5 border border-primary rounded-lg text-sm font-medium text-primary hover:bg-blue-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={assetFormTab === "Asset Issuance" && empLookup.status !== 'found'}
                className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-primary-foreground transition-colors hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ backgroundColor: "#010073" }}
                title={assetFormTab === "Asset Issuance" && empLookup.status !== 'found' ? 'Enter a valid Employee No. first' : undefined}
              >
                Assign {assetFormTab === "Asset Issuance" ? itAssetFormData.assets.length : generalAssetFormData.assets.length} Asset{(assetFormTab === "Asset Issuance" ? itAssetFormData.assets.length : generalAssetFormData.assets.length) > 1 ? 's' : ''}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
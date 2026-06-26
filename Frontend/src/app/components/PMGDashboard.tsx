import React, { useState } from "react";
import { Building2, ChevronRight, Eye } from "lucide-react";
import MasterVendorsTable, { MasterVendor } from "./MasterVendorsTable";
import { MasterVendorDetailScreen } from "./VendorManagementDashboard";

export default function PMGDashboard() {
  const [masterDetailVendor, setMasterDetailVendor] = useState<any | null>(null);
  const [masterDetailMeta, setMasterDetailMeta] = useState<MasterVendor | null>(null);

  const openMasterVendorView = (master: MasterVendor) => {
    setMasterDetailVendor(master.rawRegistration);
    setMasterDetailMeta(master);
  };

  const closeMasterVendorView = () => {
    setMasterDetailVendor(null);
    setMasterDetailMeta(null);
  };

  const renderActions = (vendor: MasterVendor) => (
    <div className="flex justify-end gap-2">
      {vendor.rawRegistration && (
        <button 
          onClick={() => openMasterVendorView(vendor)} 
          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition-colors" 
          title="View Form"
        >
          <Eye className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans selection:bg-[#010073] selection:text-white">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#010073] border-b border-[#010073]/20 shadow-lg px-6 py-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-white/10 backdrop-blur-md rounded-lg flex items-center justify-center shadow-inner border border-white/20">
              <Building2 className="w-5 h-5 text-blue-100" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white tracking-wide">PMG Dashboard</h1>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-blue-200 text-[11px] font-medium uppercase tracking-wider">Project Management and Governance</span>
                <ChevronRight className="w-3 h-3 text-blue-400/60" />
                <span className="text-blue-300 text-[11px] font-medium tracking-wide">Vendor Database</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-x-hidden p-6 lg:p-8">
        <div className="max-w-[1600px] mx-auto">
          <MasterVendorsTable renderActions={renderActions} />
        </div>
      </main>

      {/* Master Vendor Full-Screen View */}
      {masterDetailVendor && masterDetailMeta && (
        <MasterVendorDetailScreen
          vendor={masterDetailVendor}
          masterVendor={masterDetailMeta as any}
          onClose={closeMasterVendorView}
        />
      )}
    </div>
  );
}

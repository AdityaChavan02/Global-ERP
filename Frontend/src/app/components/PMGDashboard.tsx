import React, { useState, useEffect, useMemo } from "react";
import { Search, MapPin, Download, FileSpreadsheet, Building2, ChevronRight, LayoutDashboard, Eye, X } from "lucide-react";
import { getMasterVendors } from "../services/procurementApi";
import { exportVendorsToExcel } from "../utils/vendorExcelGenerator";

// Types
interface MasterVendor {
  id: string;
  registrationRequestId?: string;
  vendorId: string;
  vendorName: string;
  vendorCategory: string;
  gstNumber: string;
  contactPerson: string;
  contactPhone: string;
  contactEmail: string;
  vendorType: string;
  city: string;
  fullData?: any;
}

const MASTER_ITEMS_PER_PAGE = 10;

export default function PMGDashboard() {
  const [masterVendors, setMasterVendors] = useState<MasterVendor[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [masterSearch, setMasterSearch] = useState("");
  const [masterCategoryFilter, setMasterCategoryFilter] = useState("All");
  const [masterTypeFilter, setMasterTypeFilter] = useState("All");
  const [masterCityFilter, setMasterCityFilter] = useState("All");
  const [masterPage, setMasterPage] = useState(1);

  useEffect(() => {
    fetchMasterData();
  }, []);

  const fetchMasterData = async () => {
    try {
      setIsLoading(true);
      const resp: any = await getMasterVendors();
      const data = Array.isArray(resp?.data) ? resp.data : [];
      const mapped: MasterVendor[] = data.map((v: any) => {
        const formData = v.createdFromRequest?.registrationData?.formData ?? {};
        const companyProfile = formData?.companyProfile ?? {};
        return {
          id: v.vendorId,
          registrationRequestId: v.createdFromRequestId || undefined,
          vendorId: `V-${v.vendorId.slice(-6).toUpperCase()}`,
          vendorName: v.companyName,
          vendorCategory: v.vendorCategory,
          gstNumber: v.gstNumber,
          contactPerson: v.contactPersonName,
          contactPhone: companyProfile?.mobile || v.contactDetails || "—",
          contactEmail: companyProfile?.email || v.createdFromRequest?.vendorEmail || "—",
          vendorType: formData?.natureOfBusiness?.primaryBusiness || "—",
          city: formData?.city || companyProfile?.city || "—",
          fullData: formData,
        };
      });
      setMasterVendors(mapped);
    } catch (err) {
      console.error("Failed to fetch master vendors:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredMasterVendors = useMemo(() => {
    return masterVendors.filter((v) => {
      const matchSearch = masterSearch
        ? v.vendorName?.toLowerCase().includes(masterSearch.toLowerCase()) ||
          v.vendorId?.toLowerCase().includes(masterSearch.toLowerCase()) ||
          v.gstNumber?.toLowerCase().includes(masterSearch.toLowerCase()) ||
          v.contactPerson?.toLowerCase().includes(masterSearch.toLowerCase())
        : true;
      const matchCategory = masterCategoryFilter === "All" || v.vendorCategory === masterCategoryFilter;
      const matchType = masterTypeFilter === "All" || v.vendorType === masterTypeFilter;
      const matchCity = masterCityFilter === "All" || v.city === masterCityFilter;
      return matchSearch && matchCategory && matchType && matchCity;
    });
  }, [masterVendors, masterSearch, masterCategoryFilter, masterTypeFilter, masterCityFilter]);

  const totalMasterPages = Math.max(1, Math.ceil(filteredMasterVendors.length / MASTER_ITEMS_PER_PAGE));
  const paginatedMasterVendors = filteredMasterVendors.slice(
    (masterPage - 1) * MASTER_ITEMS_PER_PAGE,
    masterPage * MASTER_ITEMS_PER_PAGE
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
        <div className="max-w-[1600px] mx-auto space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-gray-800">Vendor Master Data</h2>
                <p className="text-xs text-gray-400 mt-0.5">Approved vendor records — permanent ERP master database</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => exportVendorsToExcel(filteredMasterVendors)}
                  className="flex items-center gap-1.5 px-3 py-1.5 border border-emerald-300 bg-emerald-50/40 rounded-md hover:bg-emerald-50 hover:border-emerald-400 transition-all text-emerald-700"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span className="text-xs font-semibold">Export</span>
                </button>
                <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-full border border-emerald-200 uppercase tracking-wide">
                  {filteredMasterVendors.length} vendors
                </span>
              </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-4">
              <div className="flex flex-wrap gap-3 items-end">
                <div className="flex-1 min-w-[220px]">
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Search</label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input type="text" value={masterSearch} onChange={(e) => setMasterSearch(e.target.value)} placeholder="Vendor ID, name, GST, contact..." className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#010073]/25 focus:border-[#010073]" />
                  </div>
                </div>
                {[
                  { label: "Category", value: masterCategoryFilter, set: setMasterCategoryFilter, options: ["Electrical", "Civil", "Mechanical", "Plumbing", "HVAC", "Materials"] },
                  { label: "Vendor Type", value: masterTypeFilter, set: setMasterTypeFilter, options: ["Manufacturer", "Supplier", "Supplier & Installer", "Contractor", "Service Provider", "Trader"] },
                  { label: "City", value: masterCityFilter, set: setMasterCityFilter, options: ["Mumbai", "Pune", "Bengaluru", "Chennai", "Delhi", "Kolkata", "Hyderabad", "Gurugram"] },
                ].map(({ label, value, set, options }) => (
                  <div key={label}>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">{label}</label>
                    <select value={value} onChange={(e) => set(e.target.value)} className="pl-3 pr-8 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#010073]/25 focus:border-[#010073] bg-white appearance-none">
                      <option value="All">All</option>
                      {options.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                ))}
                {(masterSearch || [masterCategoryFilter, masterTypeFilter, masterCityFilter].some((v) => v !== "All")) && (
                  <button onClick={() => { setMasterSearch(""); setMasterCategoryFilter("All"); setMasterTypeFilter("All"); setMasterCityFilter("All"); }} className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-500 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors">
                    <X className="w-3.5 h-3.5" />Clear
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#010073]">
                      {["Vendor ID", "Vendor Name", "Vendor Category", "GST Number", "Contact Person", "Contact Details"].map((col) => (
                        <th key={col} className="px-4 py-3 text-[10px] font-bold text-blue-200 uppercase tracking-wider whitespace-nowrap text-left">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {isLoading ? (
                      <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-gray-500">Loading master vendors...</td></tr>
                    ) : filteredMasterVendors.length === 0 ? (
                      <tr><td colSpan={6} className="px-4 py-16 text-center"><Search className="w-10 h-10 text-gray-200 mx-auto mb-3" /><p className="text-sm text-gray-400">No vendors match your filters</p></td></tr>
                    ) : (
                      paginatedMasterVendors.map((vendor, index) => (
                        <tr key={vendor.id} className={`transition-colors hover:bg-blue-50/20 ${index % 2 === 0 ? "bg-white" : "bg-gray-50/40"}`}>
                          <td className="px-4 py-3.5"><span className="font-mono text-xs font-bold text-[#010073] bg-blue-50 px-2 py-1 rounded border border-blue-200">{vendor.vendorId}</span></td>
                          <td className="px-4 py-3.5"><div className="font-semibold text-gray-900">{vendor.vendorName}</div><div className="text-[11px] text-gray-400 mt-0.5 flex items-center gap-1"><MapPin className="w-3 h-3" />{vendor.city}</div></td>
                          <td className="px-4 py-3.5"><span className="text-[11px] bg-[#010073]/8 text-[#010073] font-bold px-2 py-0.5 rounded">{vendor.vendorCategory}</span><div className="text-[10px] text-gray-500 mt-1.5 font-medium">{vendor.vendorType}</div></td>
                          <td className="px-4 py-3.5"><span className="font-mono text-[11px] text-gray-700 bg-gray-100 px-2 py-0.5 rounded">{vendor.gstNumber}</span></td>
                          <td className="px-4 py-3.5"><div className="text-xs font-medium text-gray-800">{vendor.contactPerson}</div></td>
                          <td className="px-4 py-3.5"><div className="text-xs text-gray-700">{vendor.contactPhone}</div><div className="text-[11px] text-gray-400 mt-0.5">{vendor.contactEmail}</div></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {filteredMasterVendors.length > 0 && (
                <div className="px-5 py-3 border-t border-gray-100 bg-gray-50/60 flex items-center justify-between">
                  <p className="text-xs text-gray-400">Showing <strong className="text-gray-600">{(masterPage - 1) * MASTER_ITEMS_PER_PAGE + 1}-{Math.min(masterPage * MASTER_ITEMS_PER_PAGE, filteredMasterVendors.length)}</strong> of <strong className="text-gray-600">{filteredMasterVendors.length}</strong> vendors</p>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setMasterPage(p => Math.max(1, p - 1))} disabled={masterPage === 1} className="px-3 py-1 text-xs border border-gray-300 rounded hover:bg-gray-100 text-gray-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">Previous</button>
                    <span className="px-3 py-1 text-xs bg-[#010073] text-white rounded font-bold">{masterPage} of {totalMasterPages}</span>
                    <button onClick={() => setMasterPage(p => Math.min(totalMasterPages, p + 1))} disabled={masterPage === totalMasterPages} className="px-3 py-1 text-xs border border-gray-300 rounded hover:bg-gray-100 text-gray-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">Next</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

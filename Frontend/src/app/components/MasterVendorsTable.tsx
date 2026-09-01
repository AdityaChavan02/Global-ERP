import React, { useState, useEffect, useMemo } from "react";
import { Search, MapPin, FileSpreadsheet, X, Eye, Shield } from "lucide-react";
import { getMasterVendors } from "../services/procurementApi";
import { exportVendorsToExcel } from "../utils/vendorExcelGenerator";

export interface MasterVendor {
  id: string;
  registrationRequestId?: string;
  vendorId: string;
  vendorName: string;
  vendorCategory: string;
  gstNumber: string;
  contactPerson: string;
  contactPhone: string;
  contactEmail?: string;
  vendorType?: string;
  city?: string;
  fullData?: any;
  rawRegistration?: any;
}

interface MasterVendorsTableProps {
  refreshCounter?: number;
  renderActions?: (vendor: MasterVendor) => React.ReactNode;
}

const MASTER_ITEMS_PER_PAGE = 10;

export default function MasterVendorsTable({
  refreshCounter = 0,
  renderActions,
}: MasterVendorsTableProps) {
  const [masterVendors, setMasterVendors] = useState<MasterVendor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [totalVendors, setTotalVendors] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Available filter options (populated dynamically from backend, with fallbacks)
  const [availableCategories, setAvailableCategories] = useState<string[]>(["Electrical", "Civil", "Mechanical", "Plumbing", "HVAC", "Materials"]);
  const [availableTypes, setAvailableTypes] = useState<string[]>(["Manufacturer", "Supplier", "Supplier & Installer", "Contractor", "Service Provider", "Trader"]);
  const [availableCities, setAvailableCities] = useState<string[]>(["Mumbai", "Pune", "Bengaluru", "Chennai", "Delhi", "Kolkata", "Hyderabad", "Gurugram"]);

  // Filters
  const [masterSearch, setMasterSearch] = useState("");
  const [masterCategoryFilter, setMasterCategoryFilter] = useState("All");
  const [masterTypeFilter, setMasterTypeFilter] = useState("All");
  const [masterCityFilter, setMasterCityFilter] = useState("All");
  const [masterPage, setMasterPage] = useState(1);

  useEffect(() => {
    // Debounce the search input
    const handler = setTimeout(() => {
      fetchMasterData();
    }, 300);
    return () => clearTimeout(handler);
  }, [refreshCounter, masterPage, masterSearch, masterCategoryFilter, masterTypeFilter, masterCityFilter]);

  // Reset to page 1 when filters change (except page change itself)
  useEffect(() => {
    setMasterPage(1);
  }, [masterSearch, masterCategoryFilter, masterTypeFilter, masterCityFilter]);

  const fetchMasterData = async () => {
    try {
      setIsLoading(true);
      const resp: any = await getMasterVendors({
        page: masterPage,
        limit: MASTER_ITEMS_PER_PAGE,
        search: masterSearch,
        category: masterCategoryFilter,
        type: masterTypeFilter,
        city: masterCityFilter
      });
      
      const data = Array.isArray(resp?.data) ? resp.data : [];
      setTotalVendors(resp?.total || 0);
      setTotalPages(resp?.totalPages || 1);

      if (resp?.availableFilters) {
        if (resp.availableFilters.categories?.length) setAvailableCategories(resp.availableFilters.categories);
        if (resp.availableFilters.types?.length) setAvailableTypes(resp.availableFilters.types);
        if (resp.availableFilters.cities?.length) setAvailableCities(resp.availableFilters.cities);
      }

      const mapped: MasterVendor[] = data.map((v: any) => {
        const formData = v.createdFromRequest?.registrationData?.formData ?? {};
        const companyProfile = formData?.companyProfile ?? {};
        return {
          id: v.vendorId,
          registrationRequestId: v.createdFromRequestId || undefined,
          vendorId: v.vendorId, // Already formatted as V-X from backend
          vendorName: v.companyName,
          vendorCategory: v.vendorCategory,
          gstNumber: companyProfile?.gstDetails?.[0]?.gstin || companyProfile?.gstin || v.gstNumber,
          contactPerson: v.contactPersonName,
          contactPhone: companyProfile?.mobile || v.contactDetails || "—",
          contactEmail: companyProfile?.email || v.createdFromRequest?.vendorEmail || "—",
          vendorType: formData?.natureOfBusiness?.primaryBusiness || "—",
          city: formData?.city || companyProfile?.city || "—",
          fullData: formData,
          rawRegistration: v.createdFromRequest,
        };
      });
      setMasterVendors(mapped);
    } catch (err) {
      console.error("Failed to fetch master vendors:", err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-foreground">Vendor Master Data</h2>
          <p className="text-xs text-muted-foreground/70 mt-0.5">Approved vendor records — permanent ERP master database</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => exportVendorsToExcel(masterVendors)}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-emerald-300 bg-emerald-50/40 rounded-md hover:bg-emerald-50 hover:border-emerald-400 transition-all text-emerald-700"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span className="text-xs font-semibold">Export</span>
          </button>
          <span className="text-caption font-bold bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-full border border-emerald-200 uppercase tracking-wide">
            {totalVendors} vendors
          </span>
        </div>
      </div>

      <div className="bg-card rounded-lg border border-border shadow-sm p-4">
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-caption font-bold text-muted-foreground/70 uppercase tracking-wider mb-1.5">Search</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70" />
              <input type="text" value={masterSearch} onChange={(e) => setMasterSearch(e.target.value)} placeholder="Vendor ID, name, GST, contact..." className="w-full pl-9 pr-3 py-2 border border-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/90" />
            </div>
          </div>
          {[
            { label: "Category", value: masterCategoryFilter, set: setMasterCategoryFilter, options: availableCategories },
            { label: "Vendor Type", value: masterTypeFilter, set: setMasterTypeFilter, options: availableTypes },
            { label: "City", value: masterCityFilter, set: setMasterCityFilter, options: availableCities },
          ].map(({ label, value, set, options }) => (
            <div key={label}>
              <label className="block text-caption font-bold text-muted-foreground/70 uppercase tracking-wider mb-1.5">{label}</label>
              <select value={value} onChange={(e) => set(e.target.value)} className="pl-3 pr-8 py-2 border border-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/90 bg-card appearance-none">
                <option value="All">All</option>
                {options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
          ))}
          {(masterSearch || [masterCategoryFilter, masterTypeFilter, masterCityFilter].some((v) => v !== "All")) && (
            <button onClick={() => { setMasterSearch(""); setMasterCategoryFilter("All"); setMasterTypeFilter("All"); setMasterCityFilter("All"); }} className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-muted-foreground border border-border rounded-md hover:bg-muted transition-colors">
              <X className="w-3.5 h-3.5" />Clear
            </button>
          )}
        </div>
      </div>

      <div className="bg-card rounded-lg border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-primary">
                {["Vendor ID", "Vendor Name", "Vendor Category", "GST Number", "Contact Person", "Contact Details"].map((col) => (
                  <th key={col} className="px-4 py-3 text-caption font-bold text-blue-200 uppercase tracking-wider whitespace-nowrap text-left">{col}</th>
                ))}
                {renderActions && (
                  <th className="px-4 py-3 text-caption font-bold text-blue-200 uppercase tracking-wider whitespace-nowrap text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr><td colSpan={renderActions ? 7 : 6} className="px-4 py-8 text-center text-sm text-muted-foreground">Loading master vendors...</td></tr>
              ) : masterVendors.length === 0 ? (
                <tr><td colSpan={renderActions ? 7 : 6} className="px-4 py-16 text-center"><Search className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" /><p className="text-sm text-muted-foreground/70">No vendors match your filters</p></td></tr>
              ) : (
                masterVendors.map((vendor, index) => (
                  <tr key={vendor.id} className={`transition-colors hover:bg-blue-50/20 ${index % 2 === 0 ? "bg-card" : "bg-muted/40"}`}>
                    <td className="px-4 py-3.5"><span className="font-mono text-xs font-bold text-primary bg-blue-50 px-2 py-1 rounded border border-blue-200">{vendor.vendorId}</span></td>
                    <td className="px-4 py-3.5"><div className="font-semibold text-foreground">{vendor.vendorName}</div><div className="text-caption text-muted-foreground/70 mt-0.5 flex items-center gap-1"><MapPin className="w-3 h-3" />{vendor.city}</div></td>
                    <td className="px-4 py-3.5"><span className="text-caption bg-primary/8 text-primary font-bold px-2 py-0.5 rounded">{vendor.vendorCategory}</span><div className="text-caption text-muted-foreground mt-1.5 font-medium">{vendor.vendorType}</div></td>
                    <td className="px-4 py-3.5"><span className="font-mono text-caption text-foreground bg-muted px-2 py-0.5 rounded">{vendor.gstNumber}</span></td>
                    <td className="px-4 py-3.5"><div className="text-xs font-medium text-foreground">{vendor.contactPerson}</div></td>
                    <td className="px-4 py-3.5"><div className="text-xs text-foreground">{vendor.contactPhone}</div><div className="text-caption text-muted-foreground/70 mt-0.5">{vendor.contactEmail}</div></td>
                    {renderActions && (
                      <td className="px-4 py-3.5 text-right">
                        {renderActions(vendor)}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {totalVendors > 0 && (
          <div className="px-5 py-3 border-t border-border bg-muted/60 flex items-center justify-between">
            <p className="text-xs text-muted-foreground/70">Showing <strong className="text-muted-foreground">{(masterPage - 1) * MASTER_ITEMS_PER_PAGE + 1}-{Math.min(masterPage * MASTER_ITEMS_PER_PAGE, totalVendors)}</strong> of <strong className="text-muted-foreground">{totalVendors}</strong> vendors</p>
            <div className="flex items-center gap-1">
              <button onClick={() => setMasterPage(p => Math.max(1, p - 1))} disabled={masterPage === 1} className="px-3 py-1 text-xs border border-border rounded hover:bg-muted text-muted-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed">Previous</button>
              <span className="px-3 py-1 text-xs bg-primary text-primary-foreground rounded font-bold">{masterPage} of {totalPages}</span>
              <button onClick={() => setMasterPage(p => Math.min(totalPages, p + 1))} disabled={masterPage === totalPages} className="px-3 py-1 text-xs border border-border rounded hover:bg-muted text-muted-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed">Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

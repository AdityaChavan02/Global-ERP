import React, { useState, useEffect } from "react";
import { Search, MapPin, FileSpreadsheet, X } from "lucide-react";
import { getMasterVendors } from "../services/procurementApi";
import { exportVendorsToExcel } from "../utils/vendorExcelGenerator";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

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
      setIsLoading((v) => v);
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
          contactPhone: companyProfile?.mobile || v.contactDetails || "-",
          contactEmail: companyProfile?.email || v.createdFromRequest?.vendorEmail || "-",
          vendorType: formData?.natureOfBusiness?.primaryBusiness || "-",
          city: formData?.city || companyProfile?.city || "-",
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
          <h2 className="text-section text-foreground">Vendor Master Data</h2>
          <p className="text-caption text-muted-foreground/70 mt-0.5">Approved vendor records - permanent ERP master database</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => exportVendorsToExcel(masterVendors)} className="text-good border-good/30 hover:bg-good-soft">
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export</span>
          </Button>
          <Badge variant="success">{totalVendors} vendors</Badge>
        </div>
      </div>

      <div className="bg-card rounded-card border border-border shadow-flat p-4">
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[220px]">
            <Label className="text-overline mb-1.5 block">Search</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70 z-10" />
              <Input type="text" value={masterSearch} onChange={(e) => setMasterSearch(e.target.value)} placeholder="Vendor ID, name, GST, contact..." className="pl-9" />
            </div>
          </div>
          {[
            { label: "Category", value: masterCategoryFilter, set: setMasterCategoryFilter, options: availableCategories },
            { label: "Vendor Type", value: masterTypeFilter, set: setMasterTypeFilter, options: availableTypes },
            { label: "City", value: masterCityFilter, set: setMasterCityFilter, options: availableCities },
          ].map(({ label, value, set, options }) => (
            <div key={label}>
              <Label className="text-overline mb-1.5 block">{label}</Label>
              <Select value={value} onValueChange={set}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All</SelectItem>
                  {options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ))}
          {(masterSearch || [masterCategoryFilter, masterTypeFilter, masterCityFilter].some((v) => v !== "All")) && (
            <Button variant="outline" size="sm" onClick={() => { setMasterSearch(""); setMasterCategoryFilter("All"); setMasterTypeFilter("All"); setMasterCityFilter("All"); }}>
              <X className="w-3.5 h-3.5" />Clear
            </Button>
          )}
        </div>
      </div>

      <div className="bg-card rounded-card border border-border shadow-flat overflow-hidden">
        <div className="overflow-x-auto min-w-0">
          <Table className="text-caption">
            <TableHeader>
              <TableRow>
                {["Vendor ID", "Vendor Name", "Vendor Category", "GST Number", "Contact Person", "Contact Details"].map((col) => (
                  <TableHead key={col} className="whitespace-nowrap">{col}</TableHead>
                ))}
                {renderActions && (
                  <TableHead className="whitespace-nowrap text-right">Actions</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={renderActions ? 7 : 6} className="px-4 py-8 text-center text-body text-muted-foreground">Loading master vendors...</TableCell></TableRow>
              ) : masterVendors.length === 0 ? (
                <TableRow><TableCell colSpan={renderActions ? 7 : 6} className="px-4 py-16 text-center"><Search className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" /><p className="text-body text-muted-foreground/70">No vendors match your filters</p></TableCell></TableRow>
              ) : (
                masterVendors.map((vendor) => (
                  <TableRow key={vendor.id}>
                    <TableCell><span className="font-mono text-caption font-bold text-primary bg-primary/10 px-2 py-1 rounded-field border border-primary/20">{vendor.vendorId}</span></TableCell>
                    <TableCell><div className="font-semibold text-foreground">{vendor.vendorName}</div><div className="text-caption text-muted-foreground/70 mt-0.5 flex items-center gap-1"><MapPin className="w-3 h-3" />{vendor.city}</div></TableCell>
                    <TableCell><span className="text-caption bg-primary/10 text-primary font-bold px-2 py-0.5 rounded-field">{vendor.vendorCategory}</span><div className="text-caption text-muted-foreground mt-1.5 font-medium">{vendor.vendorType}</div></TableCell>
                    <TableCell><span className="font-mono text-caption text-foreground bg-muted px-2 py-0.5 rounded-field">{vendor.gstNumber}</span></TableCell>
                    <TableCell><div className="text-caption font-medium text-foreground">{vendor.contactPerson}</div></TableCell>
                    <TableCell><div className="text-caption text-foreground">{vendor.contactPhone}</div><div className="text-caption text-muted-foreground/70 mt-0.5">{vendor.contactEmail}</div></TableCell>
                    {renderActions && (
                      <TableCell className="text-right">
                        {renderActions(vendor)}
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        {totalVendors > 0 && (
          <div className="px-5 py-3 border-t border-border bg-muted/60 flex items-center justify-between">
            <p className="text-caption text-muted-foreground/70">Showing <strong className="text-muted-foreground">{(masterPage - 1) * MASTER_ITEMS_PER_PAGE + 1}-{Math.min(masterPage * MASTER_ITEMS_PER_PAGE, totalVendors)}</strong> of <strong className="text-muted-foreground">{totalVendors}</strong> vendors</p>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="sm" onClick={() => setMasterPage(p => Math.max(1, p - 1))} disabled={masterPage === 1}>Previous</Button>
              <span className="px-3 py-1 text-caption bg-primary text-primary-foreground rounded-field font-bold">{masterPage} of {totalPages}</span>
              <Button variant="outline" size="sm" onClick={() => setMasterPage(p => Math.min(totalPages, p + 1))} disabled={masterPage === totalPages}>Next</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

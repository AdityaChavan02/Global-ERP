import { downloadXlsx } from './xlsxWrite';

export const exportVendorsToExcel = (vendors: any[]) => {
  // Map vendors to desired format for Excel
  const data = vendors.map(vendor => ({
    "Vendor ID": vendor.vendorId,
    "Vendor Name": vendor.vendorName,
    "Vendor Category": vendor.vendorCategory || vendor.category,
    "Vendor Type": vendor.vendorType,
    "City": vendor.city,
    "GST Number": vendor.fullData?.companyProfile?.gstDetails 
                    ? vendor.fullData.companyProfile.gstDetails.map((g: any) => g.gstin).join(", ") 
                    : (vendor.fullData?.companyProfile?.gstin || vendor.gstNumber),
    "Contact Person": vendor.contactPerson,
    "Contact Phone": vendor.contactPhone,
    "Contact Email": vendor.contactEmail,
    "Status": "Active",
    "Approved Date": vendor.fullData?.approvedAt ? new Date(vendor.fullData.approvedAt).toLocaleDateString("en-GB") : 'N/A'
  }));

  const dateStr = new Date().toISOString().split('T')[0];
  void downloadXlsx(`Vendor_Master_Data_${dateStr}.xlsx`, 'Vendor Master Data', data, [15, 30, 20, 20, 15, 20, 25, 15, 30, 10, 15]);
};

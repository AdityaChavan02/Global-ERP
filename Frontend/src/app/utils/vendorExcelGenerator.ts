import * as XLSX from 'xlsx';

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

  // Create worksheet
  const worksheet = XLSX.utils.json_to_sheet(data);

  // Customize column widths
  const colWidths = [
    { wch: 15 }, // Vendor ID
    { wch: 30 }, // Vendor Name
    { wch: 20 }, // Category
    { wch: 20 }, // Type
    { wch: 15 }, // City
    { wch: 20 }, // GST
    { wch: 25 }, // Contact Person
    { wch: 15 }, // Phone
    { wch: 30 }, // Email
    { wch: 10 }, // Status
    { wch: 15 }, // Approved Date
  ];
  worksheet['!cols'] = colWidths;

  // Create workbook and add worksheet
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Vendor Master Data");

  // Generate Excel file
  const dateStr = new Date().toISOString().split('T')[0];
  XLSX.writeFile(workbook, `Vendor_Master_Data_${dateStr}.xlsx`);
};

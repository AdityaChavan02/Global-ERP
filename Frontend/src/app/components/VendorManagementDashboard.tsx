import { useState, useEffect } from "react";
import { X, CheckCircle, XCircle, Eye, FileText } from "lucide-react";
import { notify } from "./ui/notify";

interface VendorRegistration {
  id: string;
  submittedAt: string;
  status: "Pending" | "Approved" | "Rejected";
  rejectionReason: string | null;
  companyProfile: any;
  bankDetails: any;
  natureOfBusiness: any;
  experience: any[];
  financial: any[];
  equipmentList: any[];
  personnel: any[];
  compliance: any;
}

export default function VendorManagementDashboard() {
  const [vendors, setVendors] = useState<VendorRegistration[]>([]);
  const [selectedVendor, setSelectedVendor] = useState<VendorRegistration | null>(null);
  const [actionType, setActionType] = useState<"view" | "approve" | "reject" | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  useEffect(() => {
    loadVendors();
  }, []);

  const loadVendors = () => {
    const stored = localStorage.getItem("vendorRegistrations");
    if (stored) {
      const parsed = JSON.parse(stored);
      setVendors(parsed);
    }
  };

  const handleApprove = (vendor: VendorRegistration) => {
    const updated = vendors.map((v) =>
      v.id === vendor.id ? { ...v, status: "Approved" as const } : v
    );
    setVendors(updated);
    localStorage.setItem("vendorRegistrations", JSON.stringify(updated));
    setSelectedVendor(null);
    setActionType(null);
  };

  const handleReject = () => {
    if (!selectedVendor || !rejectionReason.trim()) {
      notify.error("Please provide a rejection reason");
      return;
    }

    const updated = vendors.map((v) =>
      v.id === selectedVendor.id
        ? { ...v, status: "Rejected" as const, rejectionReason: rejectionReason }
        : v
    );
    setVendors(updated);
    localStorage.setItem("vendorRegistrations", JSON.stringify(updated));
    setSelectedVendor(null);
    setActionType(null);
    setRejectionReason("");
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Pending":
        return "bg-yellow-100 text-yellow-800 border-yellow-300";
      case "Approved":
        return "bg-green-100 text-green-800 border-green-300";
      case "Rejected":
        return "bg-red-100 text-red-800 border-red-300";
      default:
        return "bg-gray-100 text-gray-800 border-gray-300";
    }
  };

  const pendingVendors = vendors.filter((v) => v.status === "Pending");
  const approvedVendors = vendors.filter((v) => v.status === "Approved");
  const rejectedVendors = vendors.filter((v) => v.status === "Rejected");

  return (
    <div className="max-w-7xl mx-auto p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#010073] mb-2">Vendor Management Dashboard</h1>
        <p className="text-sm text-gray-600">Review and manage vendor registrations</p>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-yellow-50 border-2 border-yellow-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-yellow-700 uppercase tracking-wide">Pending Review</p>
              <p className="text-3xl font-bold text-yellow-900 mt-1">{pendingVendors.length}</p>
            </div>
            <div className="w-12 h-12 rounded-full bg-yellow-200 flex items-center justify-center">
              <FileText className="w-6 h-6 text-yellow-700" />
            </div>
          </div>
        </div>

        <div className="bg-green-50 border-2 border-green-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-green-700 uppercase tracking-wide">Approved</p>
              <p className="text-3xl font-bold text-green-900 mt-1">{approvedVendors.length}</p>
            </div>
            <div className="w-12 h-12 rounded-full bg-green-200 flex items-center justify-center">
              <CheckCircle className="w-6 h-6 text-green-700" />
            </div>
          </div>
        </div>

        <div className="bg-red-50 border-2 border-red-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-red-700 uppercase tracking-wide">Rejected</p>
              <p className="text-3xl font-bold text-red-900 mt-1">{rejectedVendors.length}</p>
            </div>
            <div className="w-12 h-12 rounded-full bg-red-200 flex items-center justify-center">
              <XCircle className="w-6 h-6 text-red-700" />
            </div>
          </div>
        </div>
      </div>

      {/* Vendor Table */}
      <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr style={{ backgroundColor: "#010073" }}>
                <th className="px-4 py-3 text-left text-xs font-semibold text-white uppercase tracking-wider">Company Name</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-white uppercase tracking-wider">Contact Person</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-white uppercase tracking-wider">Submitted Date</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-white uppercase tracking-wider">Status</th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-white uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {vendors.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-gray-500">
                    No vendor registrations yet
                  </td>
                </tr>
              ) : (
                vendors.map((vendor, index) => (
                  <tr key={vendor.id} className={index % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                    <td className="px-4 py-3">
                      <div className="text-sm font-medium text-gray-900">{vendor.companyProfile.legalName || "N/A"}</div>
                      <div className="text-xs text-gray-500">{vendor.companyProfile.tradeName}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-sm text-gray-900">{vendor.companyProfile.contactPerson}</div>
                      <div className="text-xs text-gray-500">{vendor.companyProfile.mobile}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">{formatDate(vendor.submittedAt)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusColor(vendor.status)}`}>
                        {vendor.status}
                      </span>
                      {vendor.status === "Rejected" && vendor.rejectionReason && (
                        <div className="mt-1 text-xs text-red-600 italic">Reason: {vendor.rejectionReason}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => {
                            setSelectedVendor(vendor);
                            setActionType("view");
                          }}
                          className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 transition-colors"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {vendor.status === "Pending" && (
                          <>
                            <button
                              onClick={() => {
                                setSelectedVendor(vendor);
                                setActionType("approve");
                              }}
                              className="p-1.5 rounded-lg hover:bg-green-50 text-green-600 transition-colors"
                              title="Approve Vendor"
                            >
                              <CheckCircle className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                setSelectedVendor(vendor);
                                setActionType("reject");
                              }}
                              className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 transition-colors"
                              title="Reject Vendor"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Details Modal */}
      {actionType === "view" && selectedVendor && (
        <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center p-4" onClick={() => { setActionType(null); setSelectedVendor(null); }}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200" style={{ backgroundColor: "#010073" }}>
              <h2 className="text-lg font-semibold text-white">Vendor Details - {selectedVendor.companyProfile.legalName}</h2>
              <button onClick={() => { setActionType(null); setSelectedVendor(null); }} className="text-white hover:text-gray-200">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-6">
              {/* Company Profile */}
              <div>
                <h3 className="text-sm font-semibold text-[#010073] mb-3">Company Profile</h3>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div><span className="font-medium text-gray-500">Legal Name:</span> <span className="text-gray-900">{selectedVendor.companyProfile.legalName}</span></div>
                  <div><span className="font-medium text-gray-500">Trade Name:</span> <span className="text-gray-900">{selectedVendor.companyProfile.tradeName}</span></div>
                  <div><span className="font-medium text-gray-500">Organization Type:</span> <span className="text-gray-900">{selectedVendor.companyProfile.orgType}</span></div>
                  <div><span className="font-medium text-gray-500">Year Established:</span> <span className="text-gray-900">{selectedVendor.companyProfile.yearEstablished}</span></div>
                  <div><span className="font-medium text-gray-500">Contact Person:</span> <span className="text-gray-900">{selectedVendor.companyProfile.contactPerson}</span></div>
                  <div><span className="font-medium text-gray-500">Mobile:</span> <span className="text-gray-900">{selectedVendor.companyProfile.mobile}</span></div>
                  <div><span className="font-medium text-gray-500">Email:</span> <span className="text-gray-900">{selectedVendor.companyProfile.email}</span></div>
                  <div><span className="font-medium text-gray-500">PAN:</span> <span className="text-gray-900">{selectedVendor.companyProfile.pan}</span></div>
                  <div><span className="font-medium text-gray-500">GSTIN:</span> <span className="text-gray-900">{selectedVendor.companyProfile.gstin}</span></div>
                </div>
              </div>

              {/* Bank Details */}
              <div>
                <h3 className="text-sm font-semibold text-[#010073] mb-3">Bank Details</h3>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div><span className="font-medium text-gray-500">Bank Name:</span> <span className="text-gray-900">{selectedVendor.bankDetails.bankName}</span></div>
                  <div><span className="font-medium text-gray-500">Account Number:</span> <span className="text-gray-900">{selectedVendor.bankDetails.accountNumber}</span></div>
                  <div><span className="font-medium text-gray-500">IFSC Code:</span> <span className="text-gray-900">{selectedVendor.bankDetails.ifscCode}</span></div>
                  <div><span className="font-medium text-gray-500">Branch:</span> <span className="text-gray-900">{selectedVendor.bankDetails.branch}</span></div>
                </div>
              </div>

              {/* Status */}
              <div>
                <h3 className="text-sm font-semibold text-[#010073] mb-3">Registration Status</h3>
                <div className="flex items-center gap-3">
                  <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${getStatusColor(selectedVendor.status)}`}>
                    {selectedVendor.status}
                  </span>
                  {selectedVendor.status === "Rejected" && selectedVendor.rejectionReason && (
                    <div className="text-sm text-red-600">
                      <span className="font-medium">Rejection Reason:</span> {selectedVendor.rejectionReason}
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
              <button onClick={() => { setActionType(null); setSelectedVendor(null); }} className="px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors" style={{ backgroundColor: "#010073" }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Approve Confirmation Modal */}
      {actionType === "approve" && selectedVendor && (
        <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center p-4" onClick={() => { setActionType(null); setSelectedVendor(null); }}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200" style={{ backgroundColor: "#0dc74b" }}>
              <h2 className="text-lg font-semibold text-white">Approve Vendor</h2>
              <button onClick={() => { setActionType(null); setSelectedVendor(null); }} className="text-white hover:text-gray-200">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                  <CheckCircle className="w-6 h-6 text-green-600" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-900">{selectedVendor.companyProfile.legalName}</p>
                  <p className="text-xs text-gray-500">Contact: {selectedVendor.companyProfile.contactPerson}</p>
                </div>
              </div>
              <p className="text-sm text-gray-700 mb-6">Are you sure you want to approve this vendor registration? The vendor will be added to the approved vendors list.</p>
              <div className="flex gap-3">
                <button onClick={() => { setActionType(null); setSelectedVendor(null); }} className="flex-1 px-4 py-2 border-2 border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                  Cancel
                </button>
                <button onClick={() => handleApprove(selectedVendor)} className="flex-1 px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors hover:opacity-90" style={{ backgroundColor: "#0dc74b" }}>
                  Approve Vendor
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal with Reason */}
      {actionType === "reject" && selectedVendor && (
        <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center p-4" onClick={() => { setActionType(null); setSelectedVendor(null); setRejectionReason(""); }}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200" style={{ backgroundColor: "#dc2626" }}>
              <h2 className="text-lg font-semibold text-white">Reject Vendor</h2>
              <button onClick={() => { setActionType(null); setSelectedVendor(null); setRejectionReason(""); }} className="text-white hover:text-gray-200">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                  <XCircle className="w-6 h-6 text-red-600" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-900">{selectedVendor.companyProfile.legalName}</p>
                  <p className="text-xs text-gray-500">Contact: {selectedVendor.companyProfile.contactPerson}</p>
                </div>
              </div>
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">Rejection Reason *</label>
                <textarea
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  rows={4}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 text-sm resize-none"
                  placeholder="Please provide a detailed reason for rejecting this vendor (e.g., incomplete documentation, failed verification, etc.)"
                />
              </div>
              <div className="flex gap-3">
                <button onClick={() => { setActionType(null); setSelectedVendor(null); setRejectionReason(""); }} className="flex-1 px-4 py-2 border-2 border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                  Cancel
                </button>
                <button onClick={handleReject} className="flex-1 px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors hover:opacity-90" style={{ backgroundColor: "#dc2626" }}>
                  Reject Vendor
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { ArrowLeft, Filter, Search, Check, X, IndianRupee, Calendar, FileText, User, TrendingUp } from "lucide-react";

interface ReimbursementRequest {
  id: string;
  empId: string;
  empName: string;
  designation: string;
  type: string;
  amount: number;
  date: string;
  description: string;
  receipt: string | null;
  status: "Pending" | "Approved" | "Rejected";
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export default function ReimbursementManagement() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState<ReimbursementRequest[]>([]);
  const [filterStatus, setFilterStatus] = useState<"All" | "Pending" | "Approved" | "Rejected">("All");
  const [searchQuery, setSearchQuery] = useState("");

  // Load reimbursement requests from localStorage
  useEffect(() => {
    const loadRequests = () => {
      const stored = localStorage.getItem("reimbursementRequests");
      if (stored) {
        setRequests(JSON.parse(stored));
      }
    };
    loadRequests();

    // Listen for storage changes
    window.addEventListener("storage", loadRequests);
    return () => window.removeEventListener("storage", loadRequests);
  }, []);

  const handleApprove = (id: string) => {
    const updated = requests.map((req) =>
      req.id === id
        ? {
            ...req,
            status: "Approved" as const,
            reviewedAt: new Date().toISOString(),
            reviewedBy: "HR Manager",
          }
        : req
    );
    setRequests(updated);
    localStorage.setItem("reimbursementRequests", JSON.stringify(updated));
  };

  const handleReject = (id: string) => {
    const updated = requests.map((req) =>
      req.id === id
        ? {
            ...req,
            status: "Rejected" as const,
            reviewedAt: new Date().toISOString(),
            reviewedBy: "HR Manager",
          }
        : req
    );
    setRequests(updated);
    localStorage.setItem("reimbursementRequests", JSON.stringify(updated));
  };

  // Filter and search
  const filteredRequests = requests
    .filter((req) => filterStatus === "All" || req.status === filterStatus)
    .filter(
      (req) =>
        req.empName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        req.empId.includes(searchQuery) ||
        req.type.toLowerCase().includes(searchQuery.toLowerCase())
    )
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

  // Calculate statistics
  const stats = {
    total: requests.length,
    pending: requests.filter((r) => r.status === "Pending").length,
    approved: requests.filter((r) => r.status === "Approved").length,
    rejected: requests.filter((r) => r.status === "Rejected").length,
    totalAmount: requests.reduce((sum, r) => sum + r.amount, 0),
    approvedAmount: requests.filter((r) => r.status === "Approved").reduce((sum, r) => sum + r.amount, 0),
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Pending":
        return "#f59e0b";
      case "Approved":
        return "#0dc74b";
      case "Rejected":
        return "#ef4444";
      default:
        return "#6b7280";
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="shadow-sm" style={{ backgroundColor: "#010073" }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <button
              onClick={() => navigate("/chat")}
              className="flex items-center gap-2 text-white hover:text-gray-200 transition-colors"
            >
              <ArrowLeft size={20} />
              <span>Back to Dashboard</span>
            </button>
            <h1 className="text-xl font-semibold text-white">Reimbursement Management</h1>
            <div className="w-32"></div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex items-center justify-between mb-2">
              <div className="text-sm font-medium text-gray-600">Total Requests</div>
              <FileText size={20} className="text-gray-400" />
            </div>
            <div className="text-3xl font-semibold" style={{ color: "#010073" }}>
              {stats.total}
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex items-center justify-between mb-2">
              <div className="text-sm font-medium text-gray-600">Pending</div>
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: "#f59e0b" }}></div>
            </div>
            <div className="text-3xl font-semibold" style={{ color: "#f59e0b" }}>
              {stats.pending}
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex items-center justify-between mb-2">
              <div className="text-sm font-medium text-gray-600">Approved</div>
              <Check size={20} style={{ color: "#0dc74b" }} />
            </div>
            <div className="text-3xl font-semibold" style={{ color: "#0dc74b" }}>
              {stats.approved}
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex items-center justify-between mb-2">
              <div className="text-sm font-medium text-gray-600">Total Amount</div>
              <TrendingUp size={20} className="text-gray-400" />
            </div>
            <div className="text-2xl font-semibold" style={{ color: "#010073" }}>
              ₹{stats.totalAmount.toLocaleString("en-IN")}
            </div>
            <div className="text-xs text-gray-500 mt-1">
              Approved: ₹{stats.approvedAmount.toLocaleString("en-IN")}
            </div>
          </div>
        </div>

        {/* Filters and Search */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <div className="flex flex-col md:flex-row gap-4 items-center">
            {/* Status Filter */}
            <div className="flex items-center gap-2 flex-1">
              <Filter size={20} className="text-gray-400" />
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as any)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-opacity-50"
                style={{ focusRingColor: "#010073" }}
              >
                <option value="All">All Requests</option>
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>

            {/* Search */}
            <div className="flex items-center gap-2 flex-1">
              <Search size={20} className="text-gray-400" />
              <input
                type="text"
                placeholder="Search by name, ID, or type..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-opacity-50"
                style={{ focusRingColor: "#010073" }}
              />
            </div>
          </div>
        </div>

        {/* Requests List */}
        <div className="space-y-4">
          {filteredRequests.length === 0 ? (
            <div className="bg-white rounded-lg shadow-md p-12 text-center">
              <FileText size={48} className="mx-auto mb-4 text-gray-300" />
              <h3 className="text-xl font-semibold text-gray-600 mb-2">No Requests Found</h3>
              <p className="text-gray-500">
                {requests.length === 0
                  ? "No reimbursement requests have been submitted yet."
                  : "Try adjusting your filters or search query."}
              </p>
            </div>
          ) : (
            filteredRequests.map((request) => (
              <div key={request.id} className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-start gap-4">
                    <div
                      className="w-12 h-12 rounded-full flex items-center justify-center text-white font-semibold"
                      style={{ backgroundColor: "#010073" }}
                    >
                      {request.empName.split(" ").map((n) => n[0]).join("").substring(0, 2)}
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold" style={{ color: "#010073" }}>
                        {request.empName}
                      </h3>
                      <p className="text-sm text-gray-600">
                        {request.designation} • EMP-{request.empId}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <span
                          className="px-3 py-1 rounded-full text-xs font-medium text-white"
                          style={{ backgroundColor: getStatusColor(request.status) }}
                        >
                          {request.status}
                        </span>
                        <span className="text-xs text-gray-500">
                          {formatDate(request.submittedAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold" style={{ color: "#0dc74b" }}>
                      ₹{request.amount.toLocaleString("en-IN")}
                    </div>
                    <div className="text-sm text-gray-500">{request.type}</div>
                  </div>
                </div>

                <div className="bg-gray-50 rounded-lg p-4 mb-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                    <div className="flex items-center gap-2 text-sm">
                      <Calendar size={16} className="text-gray-400" />
                      <span className="text-gray-600">Expense Date:</span>
                      <span className="font-medium">{request.date}</span>
                    </div>
                    {request.receipt && (
                      <div className="flex items-center gap-2 text-sm">
                        <FileText size={16} className="text-gray-400" />
                        <span className="text-gray-600">Receipt:</span>
                        <span className="font-medium text-blue-600">{request.receipt}</span>
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-sm text-gray-600 mb-1">Description:</div>
                    <p className="text-sm text-gray-800">{request.description}</p>
                  </div>
                </div>

                {request.status === "Pending" ? (
                  <div className="flex gap-3">
                    <button
                      onClick={() => handleReject(request.id)}
                      className="flex-1 py-2 rounded-lg border-2 font-medium transition-all hover:shadow-md flex items-center justify-center gap-2"
                      style={{ borderColor: "#ef4444", color: "#ef4444" }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = "#fef2f2";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = "transparent";
                      }}
                    >
                      <X size={18} />
                      Reject
                    </button>
                    <button
                      onClick={() => handleApprove(request.id)}
                      className="flex-1 py-2 rounded-lg text-white font-medium transition-all hover:shadow-md flex items-center justify-center gap-2"
                      style={{ backgroundColor: "#0dc74b" }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#0bb043")}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#0dc74b")}
                    >
                      <Check size={18} />
                      Approve
                    </button>
                  </div>
                ) : (
                  <div className="text-sm text-gray-500 text-center py-2">
                    Reviewed on {request.reviewedAt ? formatDate(request.reviewedAt) : "N/A"}
                    {request.reviewedBy && ` by ${request.reviewedBy}`}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

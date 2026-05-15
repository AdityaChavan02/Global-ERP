import { useState, useRef } from "react";
import { X, Upload, IndianRupee, Calendar, FileText, Check } from "lucide-react";

interface Employee {
  empId: string;
  empName: string;
  designation: string;
}

interface ReimbursementRequestModalProps {
  employee: Employee;
  onClose: () => void;
}

const reimbursementTypes = [
  "Travel Expenses",
  "Medical Expenses",
  "Food & Beverages",
  "Office Supplies",
  "Internet & Phone",
  "Professional Development",
  "Client Entertainment",
  "Other",
];

export default function ReimbursementRequestModal({ employee, onClose }: ReimbursementRequestModalProps) {
  const [formData, setFormData] = useState({
    type: "",
    amount: "",
    date: "",
    description: "",
  });
  const [receipt, setReceipt] = useState<File | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Get existing reimbursements from localStorage
    const existing = localStorage.getItem("reimbursementRequests");
    const reimbursements = existing ? JSON.parse(existing) : [];

    // Create new reimbursement request
    const newRequest = {
      id: Date.now().toString(),
      empId: employee.empId,
      empName: employee.empName,
      designation: employee.designation,
      type: formData.type,
      amount: parseFloat(formData.amount),
      date: formData.date,
      description: formData.description,
      receipt: receipt?.name || null,
      status: "Pending",
      submittedAt: new Date().toISOString(),
    };

    // Add to array and save
    reimbursements.push(newRequest);
    localStorage.setItem("reimbursementRequests", JSON.stringify(reimbursements));

    setIsSubmitted(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setReceipt(e.target.files[0]);
    }
  };

  if (isSubmitted) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg shadow-2xl max-w-md w-full p-8 text-center">
          <div className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ backgroundColor: "#0dc74b" }}>
            <Check size={32} className="text-white" />
          </div>
          <h2 className="text-2xl font-semibold mb-3" style={{ color: "#010073" }}>
            Request Submitted!
          </h2>
          <p className="text-gray-600 mb-6">
            Your reimbursement request has been successfully submitted to the HR department. You will be notified once it's reviewed.
          </p>
          <button
            onClick={onClose}
            className="w-full py-3 rounded-lg text-white font-medium transition-colors"
            style={{ backgroundColor: "#010073" }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#000055")}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#010073")}
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-white rounded-lg shadow-2xl max-w-2xl w-full my-8">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b" style={{ backgroundColor: "#010073" }}>
          <h2 className="text-2xl font-semibold text-white">File Reimbursement Request</h2>
          <button
            onClick={onClose}
            className="text-white hover:text-gray-300 transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6">
          {/* Employee Info (Read-only) */}
          <div className="bg-gray-50 rounded-lg p-4 mb-6 border border-gray-200">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-gray-600">Employee Name</label>
                <div className="text-gray-900 font-semibold">{employee.empName}</div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-600">Employee ID</label>
                <div className="text-gray-900 font-semibold">{employee.empId}</div>
              </div>
              <div className="col-span-2">
                <label className="text-sm font-medium text-gray-600">Designation</label>
                <div className="text-gray-900">{employee.designation || "N/A"}</div>
              </div>
            </div>
          </div>

          {/* Reimbursement Type */}
          <div className="mb-5">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Reimbursement Type <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-opacity-50"
              style={{ focusRingColor: "#010073" }}
            >
              <option value="">Select type</option>
              {reimbursementTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          {/* Amount */}
          <div className="mb-5">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Amount <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <IndianRupee size={18} className="text-gray-400" />
              </div>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-opacity-50"
                style={{ focusRingColor: "#010073" }}
                placeholder="0.00"
              />
            </div>
          </div>

          {/* Date */}
          <div className="mb-5">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Expense Date <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Calendar size={18} className="text-gray-400" />
              </div>
              <input
                type="date"
                required
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-opacity-50"
                style={{ focusRingColor: "#010073" }}
                max={new Date().toISOString().split('T')[0]}
              />
            </div>
          </div>

          {/* Description */}
          <div className="mb-5">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Description <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute top-3 left-3 pointer-events-none">
                <FileText size={18} className="text-gray-400" />
              </div>
              <textarea
                required
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                rows={4}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-opacity-50 resize-none"
                style={{ focusRingColor: "#010073" }}
                placeholder="Please provide details about this expense..."
              />
            </div>
          </div>

          {/* Receipt Upload */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Upload Receipt (Optional)
            </label>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center cursor-pointer hover:border-gray-400 transition-colors"
            >
              <Upload size={32} className="mx-auto mb-2 text-gray-400" />
              <p className="text-sm text-gray-600">
                {receipt ? (
                  <span className="font-medium" style={{ color: "#0dc74b" }}>
                    {receipt.name}
                  </span>
                ) : (
                  <>Click to upload or drag and drop</>
                )}
              </p>
              <p className="text-xs text-gray-500 mt-1">PDF, PNG, JPG up to 10MB</p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-lg border-2 font-medium transition-colors"
              style={{ borderColor: "#010073", color: "#010073" }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = "#f3f4f6";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = "transparent";
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-3 rounded-lg text-white font-medium transition-all hover:shadow-lg"
              style={{ backgroundColor: "#0dc74b" }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#0bb043")}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#0dc74b")}
            >
              Submit Request
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

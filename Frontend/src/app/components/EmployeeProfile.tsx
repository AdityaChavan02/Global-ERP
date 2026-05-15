import { useState } from "react";
import { useParams, useNavigate } from "react-router";
import { ArrowLeft, User, Phone, Calendar, CreditCard, Building, Hash, FileText } from "lucide-react";
import ReimbursementRequestModal from "./ReimbursementRequestModal";

// Employee data (imported from Chat.tsx)
const employeeData = [
  { srNo: "1",  empId: "21", empName: "[authorised representative]",         designation: "CEO",                              doj: "23-08-1984", contactNo: "1425372137", dob: "23-08-1984", aadharNo: "7762366", pan: "BP267K", bankName: "asmp", accountNumber: "000000000000", ifscCode: "000005157", uanNo: "hiviygwvyjv" },
  { srNo: "2",  empId: "22", empName: "Santosh Chougale",          designation: "Delivery Head",                    doj: "14-Apr-25",  contactNo: "1425372138", dob: "07-03-1982", aadharNo: "7762367", pan: "BP268K", bankName: "asmp", accountNumber: "000000000001", ifscCode: "000005158", uanNo: "hiviygwvyjv" },
  { srNo: "3",  empId: "23", empName: "Manasi Mohite",             designation: "Sr.Draftsman Architecture",        doj: "05-May-25",  contactNo: "1425372139", dob: "07-01-1979", aadharNo: "7762368", pan: "BP269K", bankName: "asmp", accountNumber: "000000000002", ifscCode: "000005159", uanNo: "hiviygwvyjv" },
  { srNo: "4",  empId: "24", empName: "Jyoti Salve",               designation: "QS & BD Support",                 doj: "05-May-25",  contactNo: "1425372140", dob: "22-11-1989", aadharNo: "7762369", pan: "BP270K", bankName: "asmp", accountNumber: "000000000003", ifscCode: "000005160", uanNo: "hiviygwvyjv" },
  { srNo: "5",  empId: "25", empName: "Ketki Nalawade",            designation: "Architect",                        doj: "21-Jul-25",  contactNo: "1425372141", dob: "11-11-2002", aadharNo: "7762370", pan: "BP271K", bankName: "asmp", accountNumber: "000000000004", ifscCode: "000005161", uanNo: "hiviygwvyjv" },
  { srNo: "6",  empId: "26", empName: "S Kumar",                   designation: "HOD Electrical",                  doj: "01-Jun-25",  contactNo: "1425372142", dob: "01-06-1956", aadharNo: "7762371", pan: "BP272K", bankName: "asmp", accountNumber: "000000000005", ifscCode: "000005162", uanNo: "hiviygwvyjv" },
  { srNo: "7",  empId: "27", empName: "Mohd Eakib",                designation: "Structural Design Engineer",       doj: "07-Jul-25",  contactNo: "1425372143", dob: "16-07-1998", aadharNo: "7762372", pan: "BP273K", bankName: "asmp", accountNumber: "000000000006", ifscCode: "000005163", uanNo: "hiviygwvyjv" },
  { srNo: "8",  empId: "28", empName: "Mohini Rathod",             designation: "Sr.Draftsman Architecture",        doj: "01-Aug-25",  contactNo: "1425372144", dob: "29-04-1990", aadharNo: "7762373", pan: "BP274K", bankName: "asmp", accountNumber: "000000000007", ifscCode: "000005164", uanNo: "hiviygwvyjv" },
  { srNo: "9",  empId: "29", empName: "Prashant Bachim",           designation: "Procurement",                      doj: "18-Aug-25",  contactNo: "1425372145", dob: "22-12-1995", aadharNo: "7762374", pan: "BP275K", bankName: "asmp", accountNumber: "000000000008", ifscCode: "000005165", uanNo: "hiviygwvyjv" },
  { srNo: "10", empId: "30", empName: "Anand Choudhary",           designation: "Office Boy",                       doj: "01-Aug-25",  contactNo: "1425372146", dob: "09-08-2004", aadharNo: "7762375", pan: "BP276K", bankName: "asmp", accountNumber: "000000000009", ifscCode: "000005166", uanNo: "hiviygwvyjv" },
  { srNo: "11", empId: "31", empName: "UJJAL KUMAR SING",          designation: "OPERATIONS HEAD",                  doj: "01-Apr-26",  contactNo: "1425372147", dob: "00-01-1000", aadharNo: "7762376", pan: "BP277K", bankName: "asmp", accountNumber: "000000000010", ifscCode: "000005167", uanNo: "hiviygwvyjv" },
  { srNo: "12", empId: "32", empName: "Sarvanan R",                designation: "Senior Electrical Engineer",       doj: "10-Sep-25",  contactNo: "1425372148", dob: "20-06-1978", aadharNo: "7762377", pan: "BP278K", bankName: "asmp", accountNumber: "000000000011", ifscCode: "000005168", uanNo: "hiviygwvyjv" },
  { srNo: "13", empId: "33", empName: "Jagdish Dubey",             designation: "Driver",                           doj: "08-Sep-25",  contactNo: "1425372149", dob: "06-07-1976", aadharNo: "7762378", pan: "BP279K", bankName: "asmp", accountNumber: "000000000012", ifscCode: "000005169", uanNo: "hiviygwvyjv" },
  { srNo: "14", empId: "34", empName: "Sanjeev Kumar",             designation: "Head Operations-Southern Region",  doj: "19-Sep-25",  contactNo: "1425372150", dob: "09-12-1965", aadharNo: "7762379", pan: "BP280K", bankName: "asmp", accountNumber: "000000000013", ifscCode: "000005170", uanNo: "hiviygwvyjv" },
  { srNo: "15", empId: "35", empName: "Prasanth K",                designation: "",                                 doj: "13-Oct-25",  contactNo: "1425372151", dob: "26-10-2000", aadharNo: "7762380", pan: "BP281K", bankName: "asmp", accountNumber: "000000000014", ifscCode: "000005171", uanNo: "hiviygwvyjv" },
  { srNo: "16", empId: "36", empName: "Vandana Shah",              designation: "Head Business Development (AI)",   doj: "03-Nov-25",  contactNo: "1425372152", dob: "02-02-1989", aadharNo: "7762381", pan: "BP282K", bankName: "asmp", accountNumber: "000000000015", ifscCode: "000005172", uanNo: "hiviygwvyjv" },
  { srNo: "17", empId: "37", empName: "Suraj Morajkar",            designation: "Junior Engineer",                  doj: "01-Dec-25",  contactNo: "1425372153", dob: "02-10-2001", aadharNo: "7762382", pan: "BP283K", bankName: "asmp", accountNumber: "000000000016", ifscCode: "000005173", uanNo: "hiviygwvyjv" },
  { srNo: "18", empId: "38", empName: "Sorab Singh",               designation: "Civil Engineer",                   doj: "25-Dec-25",  contactNo: "1425372154", dob: "02-10-1990", aadharNo: "7762383", pan: "BP284K", bankName: "asmp", accountNumber: "000000000017", ifscCode: "000005174", uanNo: "hiviygwvyjv" },
  { srNo: "19", empId: "39", empName: "Aditya Chavan",             designation: "AI Engineer",                      doj: "04-Apr-26",  contactNo: "1425372155", dob: "27-02-1999", aadharNo: "7762384", pan: "BP285K", bankName: "asmp", accountNumber: "000000000018", ifscCode: "000005175", uanNo: "hiviygwvyjv" },
  { srNo: "20", empId: "40", empName: "Darshan Bhatia",            designation: "Project Manager",                  doj: "20-Jan-26",  contactNo: "1425372156", dob: "16-08-1969", aadharNo: "7762385", pan: "BP286K", bankName: "asmp", accountNumber: "000000000019", ifscCode: "000005176", uanNo: "hiviygwvyjv" },
  { srNo: "21", empId: "41", empName: "Jyoti Prakash",             designation: "Sr.Civil Engineer",                doj: "27-Jan-26",  contactNo: "1425372157", dob: "04-02-1997", aadharNo: "7762386", pan: "BP287K", bankName: "asmp", accountNumber: "000000000020", ifscCode: "000005177", uanNo: "hiviygwvyjv" },
  { srNo: "22", empId: "42", empName: "Rishabh Thakur",            designation: "MEP Coordinator",                  doj: "04-Feb-26",  contactNo: "1425372158", dob: "19-08-1994", aadharNo: "7762387", pan: "BP288K", bankName: "asmp", accountNumber: "000000000021", ifscCode: "000005178", uanNo: "hiviygwvyjv" },
  { srNo: "23", empId: "43", empName: "Siddhesh Shedekar",         designation: "Export Coordinator",               doj: "14-Feb-26",  contactNo: "1425372159", dob: "16-08-1990", aadharNo: "7762388", pan: "BP289K", bankName: "asmp", accountNumber: "000000000022", ifscCode: "000005179", uanNo: "hiviygwvyjv" },
  { srNo: "24", empId: "44", empName: "Jyoti Desai",               designation: "BIM Modeler",                      doj: "16-Feb-26",  contactNo: "1425372160", dob: "22-02-2001", aadharNo: "7762389", pan: "BP290K", bankName: "asmp", accountNumber: "000000000023", ifscCode: "000005180", uanNo: "hiviygwvyjv" },
  { srNo: "25", empId: "45", empName: "Prabhakar Shukla",          designation: "Head Mechanical",                  doj: "18-Feb-26",  contactNo: "1425372161", dob: "01-11-1988", aadharNo: "7762390", pan: "BP291K", bankName: "asmp", accountNumber: "000000000024", ifscCode: "000005181", uanNo: "hiviygwvyjv" },
  { srNo: "26", empId: "46", empName: "Mohd Sazid",                designation: "Senior MEP – Site Engineer",       doj: "01-Mar-26",  contactNo: "1425372162", dob: "02-07-1995", aadharNo: "7762391", pan: "BP292K", bankName: "asmp", accountNumber: "000000000025", ifscCode: "000005182", uanNo: "hiviygwvyjv" },
  { srNo: "27", empId: "47", empName: "Raju Torane",               designation: "Draftsman - Piping & FireFighting", doj: "01-Apr-26", contactNo: "1425372163", dob: "25-10-1977", aadharNo: "7762392", pan: "BP293K", bankName: "asmp", accountNumber: "000000000026", ifscCode: "000005183", uanNo: "hiviygwvyjv" },
  { srNo: "28", empId: "48", empName: "Sharjil Shaikh",            designation: "Project Scheduler & Scrum",        doj: "06-Apr-26",  contactNo: "1425372164", dob: "21-Jan-97",  aadharNo: "7762393", pan: "BP294K", bankName: "asmp", accountNumber: "000000000027", ifscCode: "000005184", uanNo: "hiviygwvyjv" },
  { srNo: "29", empId: "49", empName: "Anand Sharma",              designation: "HR Executive",                     doj: "10-Apr-26",  contactNo: "1425372165", dob: "05-10-2001", aadharNo: "7762394", pan: "BP295K", bankName: "asmp", accountNumber: "000000000028", ifscCode: "000005185", uanNo: "hiviygwvyjv" },
];

export default function EmployeeProfile() {
  const { empId } = useParams();
  const navigate = useNavigate();
  const [showReimbursementModal, setShowReimbursementModal] = useState(false);

  const employee = employeeData.find((emp) => emp.empId === empId);

  if (!employee) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg shadow-md p-8 max-w-md w-full text-center">
          <h2 className="text-2xl font-semibold mb-4" style={{ color: "#010073" }}>Employee Not Found</h2>
          <p className="text-gray-600 mb-6">The employee profile you're looking for doesn't exist.</p>
          <button
            onClick={() => navigate("/chat")}
            className="px-6 py-2 rounded-lg text-white transition-colors"
            style={{ backgroundColor: "#010073" }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#000055")}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#010073")}
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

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
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full flex items-center justify-center text-white" style={{ backgroundColor: "#0dc74b" }}>
                <User size={20} />
              </div>
              <div className="text-white">
                <div className="text-sm opacity-90">Employee ID: {employee.empId}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Employee Header Card */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-4">
              <div
                className="w-20 h-20 rounded-full flex items-center justify-center text-white text-2xl font-semibold"
                style={{ backgroundColor: "#010073" }}
              >
                {employee.empName.split(" ").map((n) => n[0]).join("").substring(0, 2)}
              </div>
              <div>
                <h1 className="text-3xl font-semibold mb-1" style={{ color: "#010073" }}>{employee.empName}</h1>
                <p className="text-lg text-gray-600">{employee.designation || "Employee"}</p>
                <div className="flex items-center gap-2 mt-2">
                  <span className="px-3 py-1 rounded-full text-sm text-white" style={{ backgroundColor: "#0dc74b" }}>
                    Active
                  </span>
                  <span className="text-sm text-gray-500">EMP-{employee.empId}</span>
                </div>
              </div>
            </div>
            <button
              onClick={() => setShowReimbursementModal(true)}
              className="px-6 py-3 rounded-lg text-white font-medium transition-all hover:shadow-lg"
              style={{ backgroundColor: "#0dc74b" }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#0bb043")}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#0dc74b")}
            >
              <FileText className="inline-block mr-2" size={18} />
              File Reimbursement
            </button>
          </div>
        </div>

        {/* Employee Details Form */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Personal Information */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold mb-6 pb-3 border-b" style={{ color: "#010073" }}>
              Personal Information
            </h2>
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-medium text-gray-600 col-span-1">Full Name:</label>
                <div className="col-span-2 text-gray-900">{employee.empName}</div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-medium text-gray-600 col-span-1 flex items-center gap-2">
                  <Calendar size={16} />
                  Date of Birth:
                </label>
                <div className="col-span-2 text-gray-900">{employee.dob}</div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-medium text-gray-600 col-span-1 flex items-center gap-2">
                  <Phone size={16} />
                  Contact Number:
                </label>
                <div className="col-span-2 text-gray-900">{employee.contactNo}</div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-medium text-gray-600 col-span-1">Email:</label>
                <div className="col-span-2 text-gray-900">{employee.empName.toLowerCase().replace(/\s+/g, ".")}@company.ai</div>
              </div>
            </div>
          </div>

          {/* Employment Details */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold mb-6 pb-3 border-b" style={{ color: "#010073" }}>
              Employment Details
            </h2>
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-medium text-gray-600 col-span-1 flex items-center gap-2">
                  <Hash size={16} />
                  Employee ID:
                </label>
                <div className="col-span-2 text-gray-900 font-semibold" style={{ color: "#010073" }}>{employee.empId}</div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-medium text-gray-600 col-span-1">Designation:</label>
                <div className="col-span-2 text-gray-900">{employee.designation || "N/A"}</div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-medium text-gray-600 col-span-1 flex items-center gap-2">
                  <Calendar size={16} />
                  Date of Joining:
                </label>
                <div className="col-span-2 text-gray-900">{employee.doj}</div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-medium text-gray-600 col-span-1">UAN Number:</label>
                <div className="col-span-2 text-gray-900 uppercase">{employee.uanNo}</div>
              </div>
            </div>
          </div>

          {/* Identification Details */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold mb-6 pb-3 border-b" style={{ color: "#010073" }}>
              Identification Details
            </h2>
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-medium text-gray-600 col-span-1 flex items-center gap-2">
                  <CreditCard size={16} />
                  PAN Number:
                </label>
                <div className="col-span-2 text-gray-900 font-mono">{employee.pan}</div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-medium text-gray-600 col-span-1 flex items-center gap-2">
                  <CreditCard size={16} />
                  Aadhaar Number:
                </label>
                <div className="col-span-2 text-gray-900 font-mono">
                  {employee.aadharNo.replace(/(\d{4})(?=\d)/g, "$1 ")}
                </div>
              </div>
            </div>
          </div>

          {/* Bank Details */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold mb-6 pb-3 border-b" style={{ color: "#010073" }}>
              Bank Account Details
            </h2>
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-medium text-gray-600 col-span-1 flex items-center gap-2">
                  <Building size={16} />
                  Bank Name:
                </label>
                <div className="col-span-2 text-gray-900 uppercase">{employee.bankName}</div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-medium text-gray-600 col-span-1">Account Number:</label>
                <div className="col-span-2 text-gray-900 font-mono">{employee.accountNumber}</div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-medium text-gray-600 col-span-1">IFSC Code:</label>
                <div className="col-span-2 text-gray-900 font-mono">{employee.ifscCode}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Recent Activity Section */}
        <div className="bg-white rounded-lg shadow-md p-6 mt-6">
          <h2 className="text-xl font-semibold mb-4 pb-3 border-b" style={{ color: "#010073" }}>
            Recent Activity
          </h2>
          <div className="text-gray-500 text-center py-8">
            No recent activity to display
          </div>
        </div>
      </div>

      {/* Reimbursement Modal */}
      {showReimbursementModal && (
        <ReimbursementRequestModal
          employee={employee}
          onClose={() => setShowReimbursementModal(false)}
        />
      )}
    </div>
  );
}

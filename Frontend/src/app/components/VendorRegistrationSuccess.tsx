import { useLocation, useNavigate } from "react-router";
import { Download, XCircle } from "lucide-react";

export default function VendorRegistrationSuccess() {
  const navigate = useNavigate();
  const { state } = useLocation() as any; // state includes registrationId
  const registrationId = state?.registrationId;

  const formToken = state?.formToken;

  const handleDownload = async () => {
    if (registrationId && formToken) {
      try {
        const resp = await fetch(`/api/registration-data/${registrationId}?token=${formToken}`);
        if (resp.ok) {
          const result = await resp.json();
          const record = result.data || {};
          const blob = new Blob([JSON.stringify(record, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `vendor_registration_${registrationId}.json`;
          a.click();
          URL.revokeObjectURL(url);
          return;
        }
      } catch (err) {
        console.error("Failed to fetch from API, falling back to local storage", err);
      }
    }

    // Fallback to local storage if API fails or token is missing
    const localData = localStorage.getItem("vendorRegistrations");
    const registrations = localData ? JSON.parse(localData) : [];
    const record = registrations.find((r: any) => r.id === registrationId) || {};
    const blob = new Blob([JSON.stringify(record, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vendor_registration_${registrationId || "submission"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClose = () => {
    // Return to home or dashboard
    navigate("/");
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50 p-6">
      <div className="bg-white rounded-xl shadow-lg max-w-xl w-full p-8 text-center">
        <h2 className="text-2xl font-bold text-green-600 mb-4">✅ Registration Submitted Successfully</h2>
        <p className="text-gray-700 mb-6">
          Thank you for completing the vendor onboarding process.
          <br />
          Your submission has been sent to the procurement team for review.
        </p>
        <div className="flex justify-center gap-4 mb-4">
          <button
            onClick={handleDownload}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition"
          >
            <Download className="w-4 h-4" />
            Download Submitted Copy
          </button>
          <button
            onClick={handleClose}
            className="flex items-center gap-2 px-4 py-2 bg-gray-300 text-gray-800 rounded hover:bg-gray-400 transition"
          >
            <XCircle className="w-4 h-4" />
            Close Page
          </button>
        </div>
      </div>
    </div>
  );
}

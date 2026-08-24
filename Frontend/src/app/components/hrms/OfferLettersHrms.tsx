import { useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import OfferLetterForm from "../OfferLetterForm";
import OfferLetterOutput from "../OfferLetterOutput";
import { getOfferLetters, createOfferLetter, OfferLetterData } from "../../services/adminApi";

// Relocated from AdminDashboard.tsx's "Offer Letters" tab — HR-only feature,
// no longer reachable from the Admin Dashboard.
export default function OfferLettersHrms() {
  const [offerLettersList, setOfferLettersList] = useState<OfferLetterData[]>([]);
  const [offerLettersLoading, setOfferLettersLoading] = useState(false);
  const [offerLetterFormOpen, setOfferLetterFormOpen] = useState(false);
  const [offerLetterData, setOfferLetterData] = useState<any | null>(null);

  const fetchOfferLetters = async () => {
    setOfferLettersLoading(true);
    try {
      const response = await getOfferLetters();
      if (response.success) {
        setOfferLettersList(response.data);
      }
    } catch (error) {
      console.error("Failed to fetch offer letters:", error);
    } finally {
      setOfferLettersLoading(false);
    }
  };

  useEffect(() => {
    fetchOfferLetters();
  }, []);

  return (
    <PageContainer title="Offer Letters">
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-xl font-semibold text-primary">Generated Offer Letters</h2>
          <button
            onClick={() => setOfferLetterFormOpen(true)}
            className="px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-lg shadow hover:opacity-90 transition-colors"
          >
            + Create Offer Letter
          </button>
        </div>
        <div className="bg-card rounded-2xl shadow-lg border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-muted-foreground">
              <thead className="bg-muted border-b border-border text-foreground">
                <tr>
                  <th className="px-6 py-4 font-semibold">Candidate Name</th>
                  <th className="px-6 py-4 font-semibold">Email</th>
                  <th className="px-6 py-4 font-semibold">Department</th>
                  <th className="px-6 py-4 font-semibold">Designation</th>
                  <th className="px-6 py-4 font-semibold">CTC</th>
                  <th className="px-6 py-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {offerLettersLoading ? (
                  <tr><td colSpan={6} className="px-6 py-4 text-center">Loading...</td></tr>
                ) : offerLettersList.length === 0 ? (
                  <tr><td colSpan={6} className="px-6 py-4 text-center">No offer letters found.</td></tr>
                ) : (
                  offerLettersList.map((letter) => (
                    <tr key={letter.id} className="hover:bg-muted/50 transition-colors">
                      <td className="px-6 py-4 font-medium text-foreground">{letter.candidate_name}</td>
                      <td className="px-6 py-4">{letter.candidate_email}</td>
                      <td className="px-6 py-4">{letter.department}</td>
                      <td className="px-6 py-4">{letter.designation}</td>
                      <td className="px-6 py-4">{letter.annual_ctc}</td>
                      <td className="px-6 py-4">
                        {letter.sent_status ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 dark:bg-green-950 text-green-800 dark:text-green-400">Sent</span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 dark:bg-yellow-950 text-yellow-800 dark:text-yellow-400">Pending</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {offerLetterFormOpen && (
        <OfferLetterForm
          onClose={() => setOfferLetterFormOpen(false)}
          onSubmit={async (data) => {
            try {
              const res = await createOfferLetter({
                candidate_name: data.name,
                candidate_email: data.email,
                department: data.department,
                designation: data.designation,
                annual_ctc: data.employmentType === "fulltime" ? String(data.ctc) : String(data.monthlyGrossFee),
                joining_date: data.doj,
              });
              if (res.success) {
                setOfferLetterData({ ...data, id: res.data.id, isFromDb: true });
                setOfferLetterFormOpen(false);
                fetchOfferLetters();
              } else {
                console.error("Failed to create offer letter");
              }
            } catch (error) {
              console.error("Error creating offer letter:", error);
            }
          }}
        />
      )}

      {offerLetterData && (
        <OfferLetterOutput
          data={offerLetterData}
          onClose={() => setOfferLetterData(null)}
        />
      )}
    </PageContainer>
  );
}

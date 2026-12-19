import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import PageContainer from "../shell/PageContainer";
import OfferLetterForm from "../OfferLetterForm";
import OfferLetterOutput from "../OfferLetterOutput";
import { getOfferLetters, createOfferLetter, OfferLetterData } from "../../services/adminApi";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";

// Relocated from AdminDashboard.tsx's "Offer Letters" tab - HR-only feature.
// Rendered both as its own route (/hrms/offer-letters, wrapped below) and as
// the "Offer Letters" tab inside the Recruitment Tracker.
export default function OfferLettersHrms() {
  return (
    <PageContainer title="Offer Letters">
      <OfferLettersPanel />
    </PageContainer>
  );
}

export function OfferLettersPanel() {
  const location = useLocation();
  const prefill = (location.state as { prefill?: Record<string, string> } | null)?.prefill;
  const [offerLettersList, setOfferLettersList] = useState<OfferLetterData[]>([]);
  const [offerLettersLoading, setOfferLettersLoading] = useState(false);
  const [offerLetterFormOpen, setOfferLetterFormOpen] = useState(!!prefill);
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
    <>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 @md:flex-row @md:items-center @md:justify-between">
          <h2 className="text-section text-primary">Generated Offer Letters</h2>
          <Button write onClick={() => setOfferLetterFormOpen(true)}>+ Create Offer Letter</Button>
        </div>
        <div className="bg-card rounded-card shadow-raised border border-border overflow-hidden">
          <div className="overflow-x-auto min-w-0">
            <Table className="text-caption text-muted-foreground">
              <TableHeader>
                <TableRow className="bg-muted">
                  <TableHead className="text-overline">Candidate Name</TableHead>
                  <TableHead className="text-overline">Email</TableHead>
                  <TableHead className="text-overline">Department</TableHead>
                  <TableHead className="text-overline">Designation</TableHead>
                  <TableHead className="text-overline">CTC</TableHead>
                  <TableHead className="text-overline">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {offerLettersLoading ? (
                  <TableRow><TableCell colSpan={6} className="py-4 text-center">Loading...</TableCell></TableRow>
                ) : offerLettersList.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="py-4 text-center">No offer letters found.</TableCell></TableRow>
                ) : (
                  offerLettersList.map((letter) => (
                    <TableRow key={letter.id}>
                      <TableCell className="font-medium text-foreground">{letter.candidate_name}</TableCell>
                      <TableCell>{letter.candidate_email}</TableCell>
                      <TableCell>{letter.department}</TableCell>
                      <TableCell>{letter.designation}</TableCell>
                      <TableCell>{letter.annual_ctc}</TableCell>
                      <TableCell>
                        <Badge variant={letter.sent_status ? "success" : "warning"}>
                          {letter.sent_status ? "Sent" : "Pending"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      {offerLetterFormOpen && (
        <OfferLetterForm
          initial={prefill}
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
                console.error("We couldn't create offer letter just now. Please try again.");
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
    </>
  );
}

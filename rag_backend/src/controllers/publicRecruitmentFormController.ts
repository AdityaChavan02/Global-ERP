import { Request, Response } from "express";
import prisma from "../prisma/client";

// Public, unauthenticated: a candidate or an interviewer opens the emailed
// interview application / feedback form by its token and submits it. Runs on
// the shared (bypass) client on purpose, exactly like the vendor/candidate
// token forms; the token is the only credential.

/** GET /api/public/recruitment-form/:token */
export const getRecruitmentFormByToken = async (req: Request, res: Response) => {
  try {
    const token = String(req.params.token);
    const submission = await prisma.recruitmentFormSubmission.findUnique({
      where: { token },
      include: { candidate: { select: { name: true, email: true, positionTitle: true, department: true } } },
    });
    if (!submission) return res.status(404).json({ success: false, error: "This form link is not valid." });
    if (submission.expiresAt && submission.expiresAt < new Date()) {
      return res.status(410).json({ success: false, error: "This form link has ended." });
    }

    let roundNumber: number | null = null;
    if (submission.roundId) {
      const round = await prisma.interviewRound.findUnique({ where: { id: submission.roundId } });
      roundNumber = round?.roundNumber ?? null;
    }

    if (submission.status === "Sent") {
      await prisma.recruitmentFormSubmission.update({ where: { token }, data: { status: "Opened" } });
    }

    return res.json({
      success: true,
      form: {
        formType: submission.formType,
        status: submission.status === "Sent" ? "Opened" : submission.status,
        roundNumber,
        candidate: submission.candidate,
        recipientName: submission.recipientName,
        formData: submission.formData ?? null,
        submittedAt: submission.submittedAt,
      },
    });
  } catch (error: any) {
    console.error("[PublicRecruitmentForm] get error:", error);
    return res.status(500).json({ success: false, error: "We couldn't load the form just now. Please try again in a moment." });
  }
};

/** POST /api/public/recruitment-form/:token  { formData } */
export const submitRecruitmentFormByToken = async (req: Request, res: Response) => {
  try {
    const token = String(req.params.token);
    const formData = req.body?.formData;
    if (!formData || typeof formData !== "object") {
      return res.status(400).json({ success: false, error: "formData is required." });
    }
    const existing = await prisma.recruitmentFormSubmission.findUnique({ where: { token } });
    if (!existing) return res.status(404).json({ success: false, error: "This form link is not valid." });
    if (existing.expiresAt && existing.expiresAt < new Date()) {
      return res.status(410).json({ success: false, error: "This form link has ended." });
    }
    if (existing.status === "Submitted") {
      return res.status(409).json({ success: false, error: "This form has already been submitted." });
    }

    if (JSON.stringify(formData).length > 100_000) return res.status(400).json({ success: false, error: "The form is too long." });
    if (existing.formType === "interview_application") {
      const said = (k: string) => String(formData[k] ?? "").trim();
      if (!said("guardianName") || !said("gender") || said("declaration") !== "Yes" || !said("signature")) {
        return res.status(400).json({ success: false, error: "Please fill the guardian's name and gender, accept the declaration and sign." });
      }
      // Only a file uploaded here can be the CV: a candidate cannot point HR at an address of their own.
      if (said("cvUrl") && !/^\/storage\/[\w-]+\/recruitment-cv\/[\w.-]+$/.test(said("cvUrl"))) {
        return res.status(400).json({ success: false, error: "Please attach your CV again." });
      }
    }

    const submission = await prisma.recruitmentFormSubmission.update({
      where: { token },
      data: { formData, status: "Submitted", submittedAt: new Date() },
    });

    // Move the pipeline forward when the interview application comes back,
    // save the attached CV, and ask the JD requester to review it.
    if (submission.formType === "interview_application") {
      const candidate = await prisma.recruitmentCandidate.findUnique({
        where: { id: submission.candidateId },
        include: { role: { select: { id: true, title: true, jdRequestedFrom: true, jdRequestedFromName: true, createdBy: true } } },
      });
      if (candidate) {
        const cvUrl = typeof formData.cvUrl === "string" ? formData.cvUrl : null;
        const cvFileName = typeof formData.cvFileName === "string" ? formData.cvFileName : null;
        const advance = candidate.stage === "Applied" || candidate.stage === "Screening";
        if (cvUrl || advance) {
          await prisma.recruitmentCandidate.update({
            where: { id: candidate.id },
            data: {
              ...(cvUrl ? { cvUrl, cvFileName } : {}),
              ...(advance ? { stage: "Interviewing" } : {}),
            },
          });
        }

        const toRequester = !!candidate.role?.jdRequestedFrom;
        const reviewer = candidate.role?.jdRequestedFrom || candidate.role?.createdBy;
        if (reviewer) {
          try {
            const { NotificationService } = await import("../services/notification.service");
            await NotificationService.send({
              recipientEmployeeId: reviewer,
              type: toRequester ? "recruitment_application_review" : "recruitment_application_decided",
              title: "Interview application submitted",
              body: `${candidate.name} submitted the interview application for ${candidate.positionTitle}.${cvUrl ? " A CV is attached." : ""}`,
              relatedEntityType: toRequester ? "recruitment_candidate" : "RecruitmentCandidate",
              relatedEntityId: candidate.id,
              requiresAction: toRequester,
              dedupeKey: `recruitment_application_review:${candidate.id}`,
            });
          } catch (notifyErr) {
            console.error("[PublicRecruitmentForm] notify reviewer failed:", notifyErr);
          }
        }
      }
    }

    return res.json({ success: true });
  } catch (error: any) {
    console.error("[PublicRecruitmentForm] submit error:", error);
    return res.status(500).json({ success: false, error: "Could not submit the form." });
  }
};

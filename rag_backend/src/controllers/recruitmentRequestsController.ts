import { Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { NotificationService } from "../services/notification.service";

// The requester side of recruitment: any authenticated employee whom HR has
// asked for a job description, or who owns a role's JD, uses this to upload
// the JD and to review the interview applications that come in for that role.
// Runs on the shared (bypass) client with an explicit ownership WHERE clause -
// the same trust model as the public token forms - because the person is not
// HR and the recruitment_* tables are otherwise rls.is_hr()-only.

const me = (req: AuthRequest) => req.user?.employee_id ?? req.user?.empno ?? "";

/** GET /api/recruitment-requests - my JD requests + applications awaiting my review. */
export const myRecruitmentRequests = async (req: AuthRequest, res: Response) => {
  try {
    const empno = me(req);
    if (!empno) return res.status(401).json({ success: false, error: "Not signed in" });

    const roles = await prisma.recruitmentRole.findMany({
      where: { jdRequestedFrom: empno },
      orderBy: { jdRequestedAt: "desc" },
      select: {
        id: true, title: true, department: true, status: true, notes: true,
        jdRequestNote: true, jdRequestedAt: true, jdFileUrl: true, jdFileName: true, jdSubmittedAt: true,
      },
    });

    const roleIds = roles.map((r) => r.id);
    const candidates = roleIds.length
      ? await prisma.recruitmentCandidate.findMany({
          where: {
            roleId: { in: roleIds },
            submissions: { some: { formType: "interview_application", status: "Submitted" } },
          },
          orderBy: { updatedAt: "desc" },
          select: {
            id: true, name: true, email: true, positionTitle: true, department: true, roleId: true,
            cvUrl: true, cvFileName: true, stage: true, updatedAt: true,
            applicationDecision: true, applicationDecisionNote: true, applicationDecisionAt: true,
          },
        })
      : [];

    return res.json({
      success: true,
      jdRequests: roles,
      applications: candidates,
    });
  } catch (error: any) {
    console.error("[RecruitmentRequests] list error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/recruitment-requests/roles/:id/jd  { fileUrl, fileName } */
export const submitJd = async (req: AuthRequest, res: Response) => {
  try {
    const empno = me(req);
    const id = String(req.params.id);
    const fileUrl = String(req.body?.fileUrl ?? "").trim();
    const fileName = String(req.body?.fileName ?? "").trim() || null;
    if (!fileUrl) return res.status(400).json({ success: false, error: "fileUrl is required" });

    const role = await prisma.recruitmentRole.findUnique({ where: { id } });
    if (!role || role.jdRequestedFrom !== empno) {
      return res.status(404).json({ success: false, error: "No JD request for you on this role." });
    }

    const updated = await prisma.recruitmentRole.update({
      where: { id },
      data: {
        jdFileUrl: fileUrl,
        jdFileName: fileName,
        jdSubmittedAt: new Date(),
        // Auto-approve on upload: the role opens straight away. HR can still
        // re-request or replace the JD afterwards.
        status: role.status === "JD Pending" ? "Open" : role.status,
      },
    });

    if (role.createdBy) {
      await NotificationService.send({
        recipientEmployeeId: role.createdBy,
        type: "jd_submitted",
        title: "Job description received",
        body: `${role.jdRequestedFromName || "The requested person"} uploaded the JD for ${role.title}${role.department ? ` (${role.department})` : ""}. The role is now open.`,
        relatedEntityType: "RecruitmentRole",
        relatedEntityId: role.id,
        dedupeKey: `jd_submitted:${role.id}:${Date.now()}`,
      });
    }

    return res.json({ success: true, role: updated });
  } catch (error: any) {
    console.error("[RecruitmentRequests] submitJd error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** GET /api/recruitment-requests/candidates/:id - one application for my review. */
export const getApplicationForReview = async (req: AuthRequest, res: Response) => {
  try {
    const empno = me(req);
    const id = String(req.params.id);
    const candidate = await prisma.recruitmentCandidate.findUnique({
      where: { id },
      include: {
        role: { select: { id: true, title: true, department: true, jdRequestedFrom: true } },
        submissions: {
          where: { formType: "interview_application" },
          orderBy: { sentAt: "desc" },
          take: 1,
        },
      },
    });
    if (!candidate || candidate.role?.jdRequestedFrom !== empno) {
      return res.status(404).json({ success: false, error: "Not found" });
    }
    return res.json({
      success: true,
      candidate: {
        id: candidate.id,
        name: candidate.name,
        email: candidate.email,
        phone: candidate.phone,
        positionTitle: candidate.positionTitle,
        department: candidate.department,
        source: candidate.source,
        stage: candidate.stage,
        cvUrl: candidate.cvUrl,
        cvFileName: candidate.cvFileName,
        applicationDecision: candidate.applicationDecision,
        applicationDecisionNote: candidate.applicationDecisionNote,
        applicationDecisionAt: candidate.applicationDecisionAt,
        role: candidate.role,
        application: candidate.submissions[0]
          ? {
              status: candidate.submissions[0].status,
              formData: candidate.submissions[0].formData ?? null,
              submittedAt: candidate.submissions[0].submittedAt,
            }
          : null,
      },
    });
  } catch (error: any) {
    console.error("[RecruitmentRequests] getApplication error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/recruitment-requests/candidates/:id/decision  { decision, note? } */
export const decideApplication = async (req: AuthRequest, res: Response) => {
  try {
    const empno = me(req);
    const id = String(req.params.id);
    const decision = String(req.body?.decision ?? "");
    if (!["Approved", "Rejected"].includes(decision)) {
      return res.status(400).json({ success: false, error: "decision must be Approved or Rejected" });
    }
    const note = String(req.body?.note ?? "").trim() || null;

    const candidate = await prisma.recruitmentCandidate.findUnique({
      where: { id },
      include: { role: { select: { id: true, title: true, department: true, createdBy: true, jdRequestedFrom: true } } },
    });
    if (!candidate || candidate.role?.jdRequestedFrom !== empno) {
      return res.status(404).json({ success: false, error: "Not found" });
    }

    await prisma.recruitmentCandidate.update({
      where: { id },
      data: {
        applicationDecision: decision,
        applicationDecisionBy: empno,
        applicationDecisionNote: note,
        applicationDecisionAt: new Date(),
      },
    });

    if (candidate.role?.createdBy) {
      await NotificationService.send({
        recipientEmployeeId: candidate.role.createdBy,
        type: "recruitment_application_decided",
        title: `Application ${decision.toLowerCase()}`,
        body: `${candidate.role.jdRequestedFrom} ${decision === "Approved" ? "approved" : "rejected"} ${candidate.name}'s application for ${candidate.positionTitle}.${note ? ` Note: ${note}` : ""}`,
        relatedEntityType: "RecruitmentCandidate",
        relatedEntityId: candidate.id,
        dedupeKey: `recruitment_application_decided:${candidate.id}:${Date.now()}`,
      });
    }

    return res.json({ success: true });
  } catch (error: any) {
    console.error("[RecruitmentRequests] decideApplication error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

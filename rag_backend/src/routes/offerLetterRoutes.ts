import { Router } from "express";
import { AuditService } from "../services/audit.service";
import { authMiddleware, AuthRequest } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment } from "../middleware/rbac";
import { attachRlsDb } from "../middleware/rlsContext";

const router = Router();

// HRMS spec 5.5: HR only - generation and viewing of generated
// offer letters for any candidate." Applies to all three routes below.
// Scoped to "/offer-letters" specifically (not a bare router.use) because
// this router is mounted at the shared "/api" prefix alongside many others
// (see app.ts) - an unscoped router.use() here would run for every request
// that reaches this router regardless of path, including ones meant for
// routers mounted later (e.g. leave, notifications), 403-ing non-HR
// users out of completely unrelated endpoints.
router.use("/offer-letters", authMiddleware, requireAuth, requireHrDepartment, attachRlsDb);

// Get all offer letters
router.get("/offer-letters", async (req, res) => {
  try {
    const letters = await (req as AuthRequest).db!.offerLetter.findMany({
      orderBy: { created_at: "desc" },
    });
    res.json({ success: true, data: letters });
  } catch (error: any) {
    console.error("Error fetching offer letters:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Create an offer letter
router.post("/offer-letters", async (req: AuthRequest, res) => {
  try {
    const {
      candidate_name,
      candidate_email,
      department,
      designation,
      annual_ctc,
      joining_date,
      offer_letter_number,
    } = req.body;

    const newLetter = await (req as AuthRequest).db!.offerLetter.create({
      data: {
        candidate_name,
        candidate_email,
        department,
        designation,
        annual_ctc: String(annual_ctc),
        joining_date,
        offer_letter_number,
      },
    });

    await AuditService.logAction({
      userId: req.user?.id,
      action: "Generated Offer Letter",
      moduleName: "OfferLetters",
      recordId: newLetter.offer_letter_number || undefined,
      newValue: newLetter,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    res.json({ success: true, data: newLetter });
  } catch (error: any) {
    console.error("Error creating offer letter:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Update offer letter status (e.g., after sending email)
router.patch("/offer-letters/:id", async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { sent_status, sent_at } = req.body;

    const updated = await (req as AuthRequest).db!.offerLetter.update({
      where: { id: Number(id) },
      data: {
        sent_status,
        sent_at: sent_at ? new Date(sent_at) : undefined,
      },
    });

    await AuditService.logAction({
      userId: req.user?.id,
      action: "Updated Offer Letter Status",
      moduleName: "OfferLetters",
      recordId: updated.offer_letter_number || undefined,
      newValue: updated,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    res.json({ success: true, data: updated });
  } catch (error: any) {
    console.error("Error updating offer letter:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;

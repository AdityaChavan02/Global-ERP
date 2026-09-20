import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { attachRlsDb } from "../middleware/rlsContext";
import {
  listChannels,
  createChannel,
  openDm,
  getChannel,
  updateChannel,
  addMembers,
  removeMember,
  listMessages,
  postMessage,
  editMessage,
  deleteMessage,
  markRead,
} from "../controllers/channelsController";

// Team chat. Every authenticated user; RLS (rls.channel_member /
// rls.channel_manageable) scopes visibility to channels you belong to.
const router = Router();
router.use(authMiddleware, requireAuth, attachRlsDb);

router.get("/", listChannels);
router.post("/", createChannel);
router.post("/dm", openDm);
router.patch("/messages/:msgId", editMessage);
router.delete("/messages/:msgId", deleteMessage);
router.get("/:id", getChannel);
router.patch("/:id", updateChannel);
router.post("/:id/members", addMembers);
router.delete("/:id/members/:empno", removeMember);
router.get("/:id/messages", listMessages);
router.post("/:id/messages", postMessage);
router.post("/:id/read", markRead);

export default router;
